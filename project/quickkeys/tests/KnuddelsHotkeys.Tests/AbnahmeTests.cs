using System.Diagnostics;
using System.Xml.Linq;

namespace KnuddelsHotkeys.Tests;

/// <summary>
/// Stufe 4: Baut die MSI aus installer/ selbst und prüft sie ohne Installation: Identität (Produktname, Hersteller
/// Solvex, UpgradeCode, Version), MajorUpgrade und per administrativer Abbildung (msiexec /a) den vollständigen,
/// bytegleichen Paketinhalt unter Programme\Solvex\Knuddels QuickKeys; die enthaltene EXE führt nur ihren passiven
/// Selbsttest aus. Installation, Update und Deinstallation prüft danach die Installer-Abnahme des Bausteins
/// windows-release.
/// </summary>
[Trait(Kategorie.Name, Kategorie.Abnahme)]
public sealed class AbnahmeTests
{
    private const string UpgradeCode = "{867EA90E-30C1-437F-B220-6E05752DAF5A}";

    [Fact(DisplayName = "MSI installiert Knuddels QuickKeys bytegleich unter Programme\\Solvex\\Knuddels QuickKeys")]
    public void MsiIstVollstaendig()
    {
        string repository = Abnahme.Repository, area = RepositoryFiles.Root;
        var props = XDocument.Load(Path.Combine(area, "Directory.Build.props"));
        string Wert(string name) => props.Descendants(name).Single().Value.Trim();
        string version = Wert("Version"), product = Wert("Product");
        string asset = Wert("ReleaseAsset").Replace("$(Version)", version);
        string work = Path.Combine(repository, "build", "quickkeys", "abnahme-" + Guid.NewGuid().ToString("N"));
        try
        {
            string package = Path.Combine(work, "package");
            Abnahme.Build(area, "installer/KnuddelsQuickKeys.Installer.wixproj", package);
            var msis = Directory.GetFiles(package, "*.msi");
            Assert.True(msis.Length == 1 && Path.GetFileName(msis[0]) == asset, $"Erwartet genau {asset}.");
            string msi = msis[0];

            Assert.Equal(product, MsiDatenbank.Eigenschaft(msi, "ProductName"));
            Assert.Equal("Solvex", MsiDatenbank.Eigenschaft(msi, "Manufacturer"));
            Assert.Equal(UpgradeCode, MsiDatenbank.Eigenschaft(msi, "UpgradeCode"));
            Assert.Equal(version, MsiDatenbank.Eigenschaft(msi, "ProductVersion"));
            Assert.Contains(MsiDatenbank.Abfrage(msi, "SELECT `UpgradeCode` FROM `Upgrade`"), row => row[0] == UpgradeCode);

            string image = Path.Combine(work, "abbild");
            Abnahme.AdministrativeAbbildung(msi, image);
            string app = Path.Combine(image, "PFiles64", "Solvex", product);
            var expected = new Dictionary<string, string>
            {
                ["KnuddelsQuickKeys.exe"] = Path.Combine(repository, "build", "quickkeys", "obj", "KnuddelsQuickKeys.Installer", "publish", "KnuddelsQuickKeys.exe"),
                ["Set-AutostartTask.ps1"] = Path.Combine(area, "installer", "Set-AutostartTask.ps1"),
                ["dotnet-LICENSE.TXT"] = Path.Combine(area, "licenses", "dotnet-LICENSE.txt"),
                ["dotnet-THIRD-PARTY-NOTICES.TXT"] = Path.Combine(area, "licenses", "dotnet-ThirdPartyNotices.txt"),
                ["windowsdesktop-LICENSE.txt"] = Path.Combine(area, "licenses", "windowsdesktop-LICENSE.txt"),
            };
            // Außer der Kopie der MSI im Abbild enthält es genau die Paketdateien im Programmordner.
            var actual = Directory.GetFiles(image, "*", SearchOption.AllDirectories)
                .Where(path => path != Path.Combine(image, Path.GetFileName(msi)))
                .Select(path => Path.GetRelativePath(image, path)).Order(StringComparer.Ordinal);
            Assert.Equal(expected.Keys.Select(name => Path.Combine("PFiles64", "Solvex", product, name)).Order(StringComparer.Ordinal), actual);
            foreach (var (name, source) in expected)
                Assert.True(Abnahme.Hash(Path.Combine(app, name)) == Abnahme.Hash(source), $"Paketinhalt weicht ab: {name}");

            string exe = Path.Combine(app, "KnuddelsQuickKeys.exe");
            var metadata = FileVersionInfo.GetVersionInfo(exe);
            Assert.True(metadata.ProductName == product && metadata.CompanyName == "Solvex" && metadata.ProductVersion == version,
                "Produktidentität oder Version der EXE stimmt nicht.");
            string runtime = Path.Combine(work, "runtime");
            Assert.True(Abnahme.Starte(exe, runtime, "--self-test") == 0, "Passive WPF-Prüfung aus dem tatsächlichen Paket fehlgeschlagen.");
            Assert.True(Abnahme.Starte(exe, runtime, "--capture-preview") == 2, "Ungültige Aufnahmeargumente müssen vor dem regulären App-Start abgewiesen werden.");
        }
        finally
        {
            Abnahme.Entferne(work);
        }
    }
}
