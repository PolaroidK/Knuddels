using System.IO;
using System.Diagnostics;
using System.Xml.Linq;

namespace KCodeStudio.Tests;

/// <summary>
/// Stufe 4: Baut die MSI aus installer/ selbst und prüft sie ohne Installation: Identität (UpgradeCode, Produktname,
/// Hersteller Solvex, Version, Installation für alle Benutzer), MajorUpgrade, genau eine Startmenüverknüpfung, den
/// Übergang vom früheren Inno-Setup und per administrativer Abbildung (msiexec /a) die vollständige Dateiliste unter
/// Programme\Solvex\KCode Studio samt WPF-Selbsttest der entpackten EXE. Installation, Update und Deinstallation prüft
/// danach die Installer-Abnahme des Bausteins windows-release.
/// </summary>
[Trait(Kategorie.Name, Kategorie.Abnahme)]
public sealed class AbnahmeTests
{
    private const string UpgradeCode = "{F07EDAD1-FC94-47D1-B037-9E3AE85AFDA8}";
    private const string InnoSetup = "{F11345C7-B0C6-431A-8D20-0DECD0594C78}_is1";

    [Fact(DisplayName = "MSI installiert KCode Studio vollständig für alle Benutzer unter Programme\\Solvex\\KCode Studio")]
    public void MsiIstVollstaendig()
    {
        string repository = Abnahme.Repository, area = Path.Combine(repository, "project", "kcode-studio");
        var props = XDocument.Load(Path.Combine(area, "Directory.Build.props"));
        string Wert(string name) => props.Descendants(name).Single().Value.Trim();
        string version = Wert("Version"), product = Wert("Product"), company = Wert("Company");
        string asset = Wert("ReleaseAsset").Replace("$(Version)", version);
        string work = Path.Combine(repository, "build", "kcode-studio", "abnahme-" + Guid.NewGuid().ToString("N"));
        try
        {
            string package = Path.Combine(work, "package");
            Abnahme.Build(area, "installer/KCodeStudio.Installer.wixproj", package);
            var msis = Directory.GetFiles(package, "*.msi");
            Assert.True(msis.Length == 1 && Path.GetFileName(msis[0]) == asset, $"Erwartet genau {asset}.");
            string msi = msis[0];

            Assert.Equal(UpgradeCode, MsiDatenbank.Eigenschaft(msi, "UpgradeCode"));
            Assert.Equal(product, MsiDatenbank.Eigenschaft(msi, "ProductName"));
            Assert.Equal("Solvex", MsiDatenbank.Eigenschaft(msi, "Manufacturer"));
            Assert.Matches("^" + System.Text.RegularExpressions.Regex.Escape(version) + "(\\.0)*$", MsiDatenbank.Eigenschaft(msi, "ProductVersion"));
            Assert.True(MsiDatenbank.Eigenschaft(msi, "ALLUSERS") == "1", "Die MSI installiert nicht für alle Benutzer (ALLUSERS=1).");
            Assert.Contains(MsiDatenbank.Abfrage(msi, "SELECT `UpgradeCode` FROM `Upgrade`"), row => row[0] == UpgradeCode);
            var shortcuts = MsiDatenbank.Abfrage(msi, "SELECT `Directory_`, `Name` FROM `Shortcut`");
            Assert.True(shortcuts.Count == 1 && shortcuts[0][0] == "ProgramMenuFolder" && (shortcuts[0][1] == "KCode Studio" || shortcuts[0][1].EndsWith("|KCode Studio", StringComparison.Ordinal)),
                "Genau eine Startmenüverknüpfung „KCode Studio“ erwartet.");
            var actions = MsiDatenbank.Abfrage(msi, "SELECT `Action` FROM `CustomAction`").Select(row => row[0]).ToList();
            Assert.Contains("RemoveOldSetup", actions);
            Assert.Contains("RemoveOldUserSetup", actions);
            Assert.True(MsiDatenbank.Abfrage(msi, "SELECT `Key` FROM `RegLocator`").Count(row => row[0].EndsWith(InnoSetup, StringComparison.Ordinal)) == 3,
                "Suche nach dem früheren Inno-Setup (HKLM 64/32 Bit, HKCU) fehlt.");

            string image = Path.Combine(work, "abbild");
            Abnahme.AdministrativeAbbildung(msi, image);
            string app = Path.Combine(image, "PFiles64", "Solvex", "KCode Studio");
            Assert.True(Directory.Exists(app), "Programmordner Programme\\Solvex\\KCode Studio fehlt in der MSI.");
            var expected = new Dictionary<string, string>
            {
                ["README.txt"] = Path.Combine(area, "installer", "INSTALLATION.txt"),
                ["LICENSE.txt"] = Path.Combine(area, "LICENSE"),
                ["dotnet-LICENSE.TXT"] = Path.Combine(area, "licenses", "dotnet-LICENSE.txt"),
                ["dotnet-THIRD-PARTY-NOTICES.TXT"] = Path.Combine(area, "licenses", "dotnet-ThirdPartyNotices.txt"),
                ["windowsdesktop-LICENSE.txt"] = Path.Combine(area, "licenses", "windowsdesktop-LICENSE.txt"),
            };
            var actual = Directory.GetFileSystemEntries(app, "*", SearchOption.AllDirectories).Select(path => Path.GetRelativePath(app, path)).Order(StringComparer.Ordinal);
            Assert.Equal(expected.Keys.Append("KCode-Studio.exe").Order(StringComparer.Ordinal), actual);
            foreach (var (name, source) in expected)
                Assert.True(Abnahme.Hash(Path.Combine(app, name)) == Abnahme.Hash(source), $"{name} ist nicht der Text aus {Path.GetRelativePath(area, source)}.");

            string exe = Path.Combine(app, "KCode-Studio.exe");
            var metadata = FileVersionInfo.GetVersionInfo(exe);
            Assert.True(metadata.ProductName == product && metadata.CompanyName == company && metadata.ProductVersion == version,
                "Produktidentität oder Version der EXE stimmt nicht.");
            Assert.True(Abnahme.Starte(exe, Path.Combine(work, "runtime"), "--self-test") == 0, "Selbsttest der entpackten EXE fehlgeschlagen.");
        }
        finally
        {
            Abnahme.Entferne(work);
        }
    }
}
