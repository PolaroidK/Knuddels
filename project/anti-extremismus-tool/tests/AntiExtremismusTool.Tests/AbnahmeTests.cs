using System.Diagnostics;
using System.Reflection;
using System.Xml.Linq;

namespace AntiExtremismusTool.Tests;

/// <summary>
/// Stufe 4: baut die MSI aus installer/ selbst und prüft die veröffentlichte Ein-Datei-EXE (Produktdaten, temporäre
/// Windows-Hotkeyregistrierung und eingebettetes Icon über <c>--native-selftest</c>) sowie Identität und
/// Installationsordner der MSI. Installiert wird nichts; Installation, Update und Deinstallation prüft danach die
/// Installer-Abnahme des Bausteins windows-release.
/// </summary>
[Trait(Kategorie.Name, Kategorie.Abnahme)]
public sealed class AbnahmeTests
{
    [Fact(DisplayName = "MSI und veröffentlichte Anwendung tragen Produktdaten und bestehen die native Windows-Prüfung")]
    public void MsiUndVeroeffentlichteAnwendung()
    {
        if (!OperatingSystem.IsWindows()) throw new PlatformNotSupportedException("Die Abnahme der MSI läuft nur unter Windows.");
        string buildRoot = Aet.Testing.TestPaths.BuildRoot;
        string area = Path.GetFullPath(Path.Combine(buildRoot, "..", "..", "project", "anti-extremismus-tool"));
        var properties = XDocument.Load(Path.Combine(area, "Directory.Build.props")).Root!.Elements("PropertyGroup").Elements().ToList();
        string Property(string name) => properties.Single(element => element.Name.LocalName == name).Value.Trim();
        string version = Property("Version"), product = Property("Product"), company = Property("Company");
        string asset = Property("ReleaseAsset").Replace("$(Version)", version, StringComparison.Ordinal);
        Assert.Matches("^[0-9]+\\.[0-9]+$", version);
        string delivery = Path.Combine(buildRoot, "abnahme-" + Guid.NewGuid().ToString("N"));
        string runtime = Path.Combine(buildRoot, "native-test-runtime-" + Guid.NewGuid().ToString("N"));
        try
        {
            Build(area, "installer/AntiExtremismusTool.Installer.wixproj", version, delivery);
            var msi = Directory.GetFiles(delivery, "*.msi");
            Assert.True(msi.Length == 1 && Path.GetFileName(msi[0]) == asset, $"Erwartet genau die MSI {asset}.");

            var published = Directory.GetFiles(Path.Combine(buildRoot, "obj", "AntiExtremismusTool.Installer", "publish"), "*", SearchOption.AllDirectories);
            Assert.True(published.Length == 1 && Path.GetFileName(published[0]) == "AntiExtremismusTool.exe",
                "Die veröffentlichte Anwendung besteht nicht aus genau der eigenständigen EXE.");
            var metadata = FileVersionInfo.GetVersionInfo(published[0]);
            Assert.Equal(product, metadata.ProductName);
            Assert.Equal(company, metadata.CompanyName);
            Assert.Equal(version, metadata.ProductVersion?.Trim());

            // Die entpackte Laufzeit der Ein-Datei-EXE gehört nach build/, nicht in das Benutzerprofil.
            var start = new ProcessStartInfo(published[0]) { UseShellExecute = false, CreateNoWindow = true };
            start.ArgumentList.Add("--native-selftest");
            start.Environment["DOTNET_BUNDLE_EXTRACT_BASE_DIR"] = runtime;
            using (var process = Process.Start(start)!)
            {
                if (!process.WaitForExit(TimeSpan.FromSeconds(60)))
                {
                    process.Kill(true);
                    process.WaitForExit();
                    Assert.Fail("Zeitlimit der nativen Windows-/Icon-Prüfung überschritten.");
                }
                Assert.True(process.ExitCode == 0, "Native Windows-/Icon-Prüfung der veröffentlichten EXE fehlgeschlagen.");
            }

            Assert.Equal(product, MsiValue(msi[0], "SELECT Value FROM Property WHERE Property='ProductName'"));
            Assert.Equal(company, MsiValue(msi[0], "SELECT Value FROM Property WHERE Property='Manufacturer'"));
            Assert.Equal(version, MsiValue(msi[0], "SELECT Value FROM Property WHERE Property='ProductVersion'"));
            // Installationsordner Programme\Solvex\<Product>; DefaultDir trägt gegebenenfalls Kurz- und Langnamen.
            Assert.Equal(product, MsiValue(msi[0], "SELECT DefaultDir FROM Directory WHERE Directory='INSTALLFOLDER'").Split('|').Last());
            Assert.Equal("Solvex", MsiValue(msi[0], "SELECT DefaultDir FROM Directory WHERE Directory='SOLVEXFOLDER'").Split('|').Last());
        }
        finally
        {
            Delete(delivery, buildRoot);
            Delete(runtime, buildRoot);
        }
    }

    /// <summary>Baut im Bereichsordner (dessen global.json legt das SDK fest) ohne MSBuild-Umgebung des Testlaufs.</summary>
    private static void Build(string area, string project, string version, string output)
    {
        var start = new ProcessStartInfo("dotnet") { WorkingDirectory = area, UseShellExecute = false };
        foreach (var argument in new[] { "build", project, "-c", "Release", "--no-incremental", "--nologo", "-p:Version=" + version, "-o", output })
            start.ArgumentList.Add(argument);
        foreach (var key in start.Environment.Keys.Where(key => key.StartsWith("MSBuild", StringComparison.OrdinalIgnoreCase)).ToList())
            start.Environment.Remove(key);
        using var process = Process.Start(start)!;
        Assert.True(process.WaitForExit(TimeSpan.FromMinutes(10)), "Der MSI-Build überschreitet das Zeitlimit.");
        Assert.True(process.ExitCode == 0, "Die MSI konnte nicht erstellt werden.");
    }

    /// <summary>Liest den ersten Wert einer Abfrage aus der MSI-Datenbank (nur lesend, über Windows Installer).</summary>
    private static string MsiValue(string msi, string query)
    {
        if (!OperatingSystem.IsWindows()) throw new PlatformNotSupportedException();
        object Invoke(object target, string name, BindingFlags flags, params object?[]? arguments) =>
            target.GetType().InvokeMember(name, flags, null, target, arguments)!;
        var installer = Activator.CreateInstance(Type.GetTypeFromProgID("WindowsInstaller.Installer", throwOnError: true)!)!;
        var database = Invoke(installer, "OpenDatabase", BindingFlags.InvokeMethod, msi, 0);
        var view = Invoke(database, "OpenView", BindingFlags.InvokeMethod, query);
        Invoke(view, "Execute", BindingFlags.InvokeMethod, null);
        var record = view.GetType().InvokeMember("Fetch", BindingFlags.InvokeMethod, null, view, null);
        Assert.NotNull(record);
        var value = (string)Invoke(record, "StringData", BindingFlags.GetProperty, 1);
        Invoke(view, "Close", BindingFlags.InvokeMethod, null);
        foreach (var item in new[] { record, view, database, installer }) System.Runtime.InteropServices.Marshal.FinalReleaseComObject(item);
        return value;
    }

    /// <summary>Eigene Prüfstände direkt löschen; ein gerade beendeter Prozess kann Handles noch kurz halten.</summary>
    private static void Delete(string directory, string root)
    {
        for (var attempt = 1; ; attempt++)
        {
            try { Aet.Testing.TestCleanup.Delete(directory, root); return; }
            catch (Exception error) when (error is IOException or UnauthorizedAccessException && attempt < 5) { Thread.Sleep(2000); }
        }
    }
}
