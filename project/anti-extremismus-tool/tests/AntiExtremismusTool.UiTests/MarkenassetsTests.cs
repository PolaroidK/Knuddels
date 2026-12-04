using System.Diagnostics;
using System.IO;

namespace AntiExtremismusTool.UiTests;

/// <summary>
/// assets/aet.png und assets/aet.ico sind die versionierten Ableitungen aus assets/aet-source.png. Das Werkzeug
/// tools/BrandAssets erzeugt sie in einem eigenen Prüfordner unter build/anti-extremismus-tool/ neu; die Ergebnisse
/// müssen bytegleich mit den versionierten Dateien sein.
/// </summary>
[Trait(Kategorie.Name, Kategorie.Oberflaeche)]
public sealed class MarkenassetsTests
{
    [Fact(DisplayName = "Logo und Windows-Icon entsprechen der Ableitung aus der Logo-Quelle")]
    public async Task LogoUndIconSindAktuell()
    {
        string buildRoot = Aet.Testing.TestPaths.BuildRoot;
        string area = Path.GetFullPath(Path.Combine(buildRoot, "..", "..", "project", "anti-extremismus-tool"));
        string parent = Path.Combine(buildRoot, "brand-assets-tests");
        string work = Path.Combine(parent, Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(work);
        try
        {
            File.Copy(Path.Combine(area, "assets", "aet-source.png"), Path.Combine(work, "aet-source.png"));
            var start = new ProcessStartInfo("dotnet") { WorkingDirectory = area, UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, RedirectStandardError = true };
            foreach (var argument in new[] { "run", "--project", "tools/BrandAssets/BrandAssets.csproj", "-c", "Release", "--", work })
                start.ArgumentList.Add(argument);
            foreach (var key in start.Environment.Keys.Where(key => key.StartsWith("MSBuild", StringComparison.OrdinalIgnoreCase)).ToList())
                start.Environment.Remove(key);
            using (var process = Process.Start(start)!)
            {
                var error = process.StandardError.ReadToEndAsync();
                var output = await process.StandardOutput.ReadToEndAsync();
                Assert.True(process.WaitForExit(TimeSpan.FromMinutes(5)), "Die Erzeugung der Markenassets überschreitet das Zeitlimit.");
                Assert.True(process.ExitCode == 0, "tools/BrandAssets ist fehlgeschlagen:\n" + output + await error);
            }
            foreach (var name in new[] { "aet.png", "aet.ico" })
                Assert.True(File.ReadAllBytes(Path.Combine(area, "assets", name)).AsSpan().SequenceEqual(File.ReadAllBytes(Path.Combine(work, name))),
                    $"assets/{name} entspricht nicht der Ableitung aus assets/aet-source.png; tools/BrandAssets mit dem Ordner assets ausführen.");
        }
        finally
        {
            Aet.Testing.TestCleanup.Delete(work, parent);
        }
    }
}
