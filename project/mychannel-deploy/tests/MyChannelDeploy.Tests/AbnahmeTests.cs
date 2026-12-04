using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Text.RegularExpressions;
using System.Xml.Linq;

namespace MyChannelDeploy.Tests;

/// <summary>
/// Stufe 4: baut die MSI aus installer/ selbst und weist nach, dass sie kontenfrei aus den unveränderten Quellen
/// entsteht: genau &lt;ReleaseAsset&gt;, Version, Produktname und Hersteller in Anwendung und MSI, keine Profil- oder
/// Zugangsdaten im Paket, unveränderter Quellstand des Bereichs und abgewiesene Einbettung über BundledProfileFile.
/// Installiert wird nichts; Installation, Update und Deinstallation prüft danach die Installer-Abnahme des Bausteins
/// windows-release, die installierte Anwendung im Release-Weg tests/installer_integration.py.
/// </summary>
[Trait(Kategorie.Name, Kategorie.Abnahme)]
public sealed class AbnahmeTests
{
    private static readonly Regex ProfileData = new(@"ftp_profiles|ftp\.md$|\.v1$|profiles?\.json$", RegexOptions.IgnoreCase);

    [Fact(DisplayName = "Kontenfreie MSI entsteht aus unveränderten Quellen mit Version, Produktname und Hersteller")]
    public void KontenfreieMsiAusUnveraendertenQuellen()
    {
        string repository = FindRepository(), area = Path.Combine(repository, "project", "mychannel-deploy");
        string build = Path.Combine(repository, "build", "mychannel-deploy");
        var properties = XDocument.Load(Path.Combine(area, "Directory.Build.props")).Root!.Elements("PropertyGroup").Elements().ToList();
        string Property(string name) => properties.Single(element => element.Name.LocalName == name).Value.Trim();
        string version = Property("Version"), product = Property("Product"), company = Property("Company");
        string asset = Property("ReleaseAsset").Replace("$(Version)", version, StringComparison.Ordinal);
        Assert.Matches("^[0-9]+\\.[0-9]+$", version);
        Assert.Equal($"MyChannel-Deploy-{version}.msi", asset);
        string delivery = Path.Combine(build, "abnahme-" + Guid.NewGuid().ToString("N"));
        string sources = Run(area, "git", "-C", area, "status", "--porcelain", "--untracked-files=all", "--", ".").Output;
        try
        {
            var result = Run(area, "dotnet", "build", "installer/MyChannelDeploy.Installer.wixproj", "-c", "Release", "--no-incremental", "--nologo",
                "-p:Version=" + version, "-o", delivery);
            Assert.True(result.ExitCode == 0, "Die MSI konnte nicht erstellt werden:\n" + result.Output);
            var msi = Directory.GetFiles(delivery, "*.msi");
            Assert.True(msi.Length == 1 && Path.GetFileName(msi[0]) == asset, $"Erwartet genau die MSI {asset}.");
            Assert.Equal(sources, Run(area, "git", "-C", area, "status", "--porcelain", "--untracked-files=all", "--", ".").Output);

            string exe = Path.Combine(build, "obj", "MyChannelDeploy.Installer", "publish", "MyChannel Deploy.exe");
            var metadata = FileVersionInfo.GetVersionInfo(exe);
            Assert.Equal(product, metadata.ProductName);
            Assert.Equal(company, metadata.CompanyName);
            Assert.Equal(version, metadata.ProductVersion?.Trim());

            Assert.Equal([product], MsiValues(msi[0], "SELECT Value FROM Property WHERE Property='ProductName'"));
            Assert.Equal([company], MsiValues(msi[0], "SELECT Value FROM Property WHERE Property='Manufacturer'"));
            Assert.Equal([version], MsiValues(msi[0], "SELECT Value FROM Property WHERE Property='ProductVersion'"));
            // Dateinamen der MSI tragen gegebenenfalls Kurz- und Langnamen („KURZ~1.EXE|Langer Name.exe“).
            var files = MsiValues(msi[0], "SELECT FileName FROM File").Select(name => name.Split('|').Last()).ToList();
            Assert.Contains("MyChannel Deploy.exe", files);
            Assert.DoesNotContain(files, name => ProfileData.IsMatch(name));
        }
        finally
        {
            if (Directory.Exists(delivery)) Directory.Delete(delivery, true);
        }
    }

    [Fact(DisplayName = "Eingebettete Zugangsdaten über BundledProfileFile weist der Build ab")]
    public void EingebetteteZugangsdatenWerdenAbgewiesen()
    {
        string area = Path.Combine(FindRepository(), "project", "mychannel-deploy");
        var result = Run(area, "dotnet", "build", "src/MyChannelDeploy/MyChannelDeploy.csproj", "-c", "Release", "--nologo",
            "-p:BundledProfileFile=synthetisch-nicht-vorhanden.json");
        Assert.NotEqual(0, result.ExitCode);
        Assert.Contains("Eingebettete Zugangsdaten", result.Output);
    }

    /// <summary>Startet im Bereichsordner (dessen global.json legt das SDK fest) ohne MSBuild-Umgebung des Testlaufs.</summary>
    private static (int ExitCode, string Output) Run(string directory, string file, params string[] arguments)
    {
        var start = new ProcessStartInfo(file) { WorkingDirectory = directory, UseShellExecute = false, RedirectStandardOutput = true, RedirectStandardError = true };
        foreach (var argument in arguments) start.ArgumentList.Add(argument);
        foreach (var key in start.Environment.Keys.Where(key => key.StartsWith("MSBuild", StringComparison.OrdinalIgnoreCase)).ToList())
            start.Environment.Remove(key);
        using var process = Process.Start(start)!;
        var error = process.StandardError.ReadToEndAsync();
        var output = process.StandardOutput.ReadToEnd();
        Assert.True(process.WaitForExit(TimeSpan.FromMinutes(10)), $"{file} überschreitet das Zeitlimit.");
        return (process.ExitCode, output + error.Result);
    }

    /// <summary>Liest alle Werte der ersten Spalte einer Abfrage aus der MSI-Datenbank (nur lesend, über Windows Installer).</summary>
    private static List<string> MsiValues(string msi, string query)
    {
        object? Invoke(object target, string name, BindingFlags flags, params object?[]? arguments) =>
            target.GetType().InvokeMember(name, flags, null, target, arguments);
        var installer = Activator.CreateInstance(Type.GetTypeFromProgID("WindowsInstaller.Installer", throwOnError: true)!)!;
        var database = Invoke(installer, "OpenDatabase", BindingFlags.InvokeMethod, msi, 0)!;
        var view = Invoke(database, "OpenView", BindingFlags.InvokeMethod, query)!;
        Invoke(view, "Execute", BindingFlags.InvokeMethod, null);
        var values = new List<string>();
        for (var record = Invoke(view, "Fetch", BindingFlags.InvokeMethod, null); record is not null; record = Invoke(view, "Fetch", BindingFlags.InvokeMethod, null))
        {
            values.Add((string)Invoke(record, "StringData", BindingFlags.GetProperty, 1)!);
            System.Runtime.InteropServices.Marshal.FinalReleaseComObject(record);
        }
        Invoke(view, "Close", BindingFlags.InvokeMethod, null);
        foreach (var item in new[] { view, database, installer }) System.Runtime.InteropServices.Marshal.FinalReleaseComObject(item);
        return values;
    }

    private static string FindRepository()
    {
        for (var directory = new DirectoryInfo(AppContext.BaseDirectory); directory != null; directory = directory.Parent)
            if (File.Exists(Path.Combine(directory.FullName, "agent-rules.json"))) return directory.FullName;
        throw new InvalidOperationException("Repository-Stamm mit agent-rules.json nicht gefunden.");
    }
}
