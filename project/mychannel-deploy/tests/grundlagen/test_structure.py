"""Bereichswurzel project/mychannel-deploy im gemeinsamen Repository prüfen."""
from pathlib import Path
import re
import subprocess
import unittest

AREA_ROOT = Path(__file__).resolve().parents[2]
REPOSITORY_ROOT = AREA_ROOT.parents[1]
AREA = "project/mychannel-deploy"
ALLOWED_ROOT_ENTRIES = {
    "UEBERBLICK.md", "CHANGELOG.md", "LICENSE", "THIRD_PARTY_NOTICES.md", ".gitignore", "global.json", "NuGet.Config",
    "Directory.Build.props", "testplan.json", "contracts", "docs", "installer", "licenses", "src", "tests", "tools",
}
REQUIRED_FILES = [
    "UEBERBLICK.md", "Directory.Build.props", "CHANGELOG.md", "docs/RELEASE_NOTES.md",
    "docs/ENTWICKLUNG.md", "docs/BEDIENUNG.md", "docs/ARCHITEKTUR.md", "docs/VORSCHAU.md",
    "src/MyChannelDeploy/MyChannelDeploy.csproj", "tests/MyChannelDeploy.Tests/MyChannelDeploy.Tests.csproj",
    "tests/MyChannelDeploy.UiTests/MyChannelDeploy.UiTests.csproj", "testplan.json",
    "installer/MyChannelDeploy.Installer.wixproj", "installer/Package.wxs",
    "tests/installer_integration.py", "tools/capture_preview.py", "tools/remove_path.py",
]
# README und AGENTS mit beliebiger Endung; vorgeschriebene Namen wie docs/screenshots/readme-vorschau.jpg bleiben erlaubt.
FORBIDDEN_NAMES = re.compile(r"^(README(\..*)?|AGENTS(\..*)?|agent-rules\.json|agents-rules\.json|\.github)$", re.IGNORECASE)
OUTPUT_DIRECTORIES = {"bin", "obj", "build", "dist", "previews", "test-fixtures", "installer-probe"}
LINK = re.compile(r"\]\(([^)\s]+)\)|src=\"([^\"]+)\"")


def git(*arguments: str) -> str:
    return subprocess.run(["git", "-C", str(AREA_ROOT), *arguments], check=True, capture_output=True, text=True, encoding="utf-8").stdout


def versioned_files() -> set[str]:
    """Versionierte und zur Versionierung vorgesehene (nicht ignorierte) Dateien, relativ zur Bereichswurzel."""
    return {line for line in git("ls-files", "--cached", "--others", "--exclude-standard", "--", ".").splitlines() if line}


class AreaStructureTests(unittest.TestCase):
    def test_area_root_lies_in_repository(self):
        toplevel = Path(git("rev-parse", "--show-toplevel").strip()).resolve()
        self.assertEqual(toplevel, REPOSITORY_ROOT.resolve(), "Die Bereichswurzel muss zwei Ebenen unter dem Repository-Stamm liegen.")
        self.assertEqual(AREA_ROOT.relative_to(toplevel).as_posix(), AREA)

    def test_windows_share_one_frame(self):
        windows = [path for path in (AREA_ROOT / "src/MyChannelDeploy").glob("*.xaml") if "<Window " in path.read_text(encoding="utf-8")]
        self.assertTrue(windows, "Keine Fenster gefunden.")
        for path in windows:
            text = path.read_text(encoding="utf-8")
            self.assertIn('Style="{StaticResource AppWindow}"', text, f"{path.name}: gemeinsamer Fensterrahmen fehlt.")
            for own in ("WindowStyle=", "AllowsTransparency=", "ColumnHeaderHeight="):
                self.assertNotIn(own, text, f"{path.name}: {own} gehört in den gemeinsamen Stil.")

    def test_overview_exists_and_links_resolve(self):
        overview = AREA_ROOT / "UEBERBLICK.md"
        self.assertTrue(overview.is_file(), "UEBERBLICK.md fehlt in der Bereichswurzel.")
        files = versioned_files()
        for match in LINK.finditer(overview.read_text(encoding="utf-8")):
            target = match.group(1) or match.group(2)
            if re.match(r"^(https?:|mailto:|#)", target):
                continue
            relative = target.split("#", 1)[0]
            self.assertTrue((AREA_ROOT / relative).is_file(), f"Linkziel fehlt: {target}")
            if relative == '../../README.md':
                self.assertTrue(git('ls-files', '--cached', '--others', '--exclude-standard', '--', relative).strip(), 'Stamm-README ist ignoriert oder fehlt.')
            else:
                self.assertIn(relative, files, f"Linkziel ist nicht versioniert oder ignoriert: {target}")

    def test_no_root_level_documents_in_area(self):
        for path in AREA_ROOT.rglob("*"):
            self.assertFalse(FORBIDDEN_NAMES.match(path.name), f"Im Bereich nicht erlaubt: {path.relative_to(AREA_ROOT)}")

    def test_only_allowed_entries_in_area_root(self):
        for entry in AREA_ROOT.iterdir():
            self.assertIn(entry.name, ALLOWED_ROOT_ENTRIES, f"Unerlaubter Eintrag in der Bereichswurzel: {entry.name}")
        self.assertFalse((AREA_ROOT / "project").exists(), "Die frühere innere project/-Ebene ist aufgelöst.")
        # .NET-Komponenten liegen je Projekt unter src/<Projekt>/; der frühere Bauweg build_exe.py mit Releasekandidat ist abgelöst.
        self.assertEqual(sorted(p.name for p in (AREA_ROOT / "src").iterdir()), ["MyChannelDeploy"])
        for former in ("tools/build_exe.py", "tools/ci"):
            self.assertFalse((AREA_ROOT / former).exists(), f"Abgelöst: {former}")

    def test_required_files_are_versioned(self):
        files = versioned_files()
        for relative in REQUIRED_FILES:
            self.assertTrue((AREA_ROOT / relative).is_file(), f"Pflichtdatei fehlt: {relative}")
            self.assertIn(relative, files, f"Pflichtdatei ist nicht versioniert: {relative}")

    def test_no_build_outputs_inside_area(self):
        for path in AREA_ROOT.rglob("*"):
            if path.is_dir() and path.name.lower() in OUTPUT_DIRECTORIES:
                self.fail(f"Ausgaben gehören nach build/mychannel-deploy/ im Repository-Stamm, nicht nach {path.relative_to(AREA_ROOT)}")
        for name in ("release-manifest.json", "*.msi", "*.wixpdb", "*.exe"):
            self.assertFalse(list(AREA_ROOT.rglob(name)), f"Erzeugte Datei im Bereich: {name}")

    def test_build_props_redirect_to_repository_build_root(self):
        props = (AREA_ROOT / "Directory.Build.props").read_text(encoding="utf-8")
        self.assertIn("$(MSBuildThisFileDirectory)..\\..\\build\\mychannel-deploy\\", props)

    def test_installer_is_single_wix_project(self):
        # Genau ein WiX-Projekt aus NuGet; kein Inno-Setup-Skript mehr im Bereich.
        self.assertEqual([p.name for p in (AREA_ROOT / "installer").glob("*.wixproj")], ["MyChannelDeploy.Installer.wixproj"])
        self.assertFalse(list(AREA_ROOT.rglob("*.iss")), "Inno-Setup-Skripte sind ersetzt.")
        project = (AREA_ROOT / "installer/MyChannelDeploy.Installer.wixproj").read_text(encoding="utf-8")
        self.assertTrue(project.startswith('<Project Sdk="WixToolset.Sdk/6.0.2">'))
        props = (AREA_ROOT / "Directory.Build.props").read_text(encoding="utf-8")
        self.assertEqual(len(re.findall(r"<Version>", props)), 1)
        self.assertIn("<Product>MyChannel Deploy</Product>", props)
        self.assertIn("<ReleaseAsset>MyChannel-Deploy-$(Version).msi</ReleaseAsset>", props)

    def test_installer_uses_solvex_program_folder_and_removes_inno_setup(self):
        # Feste Installation für alle Benutzer unter Programme\Solvex; das frühere Inno-Setup wird still entfernt.
        package = (AREA_ROOT / "installer/Package.wxs").read_text(encoding="utf-8")
        self.assertIn('Manufacturer="Solvex"', package)
        self.assertIn('Scope="perMachine"', package)
        self.assertIn("<MajorUpgrade ", package)
        self.assertRegex(package, r'<StandardDirectory Id="ProgramFiles64Folder">\s*<Directory Id="SOLVEXFOLDER" Name="Solvex">\s*'
                                  r'<Directory Id="INSTALLFOLDER" Name="MyChannel Deploy"')
        self.assertIn(r"Uninstall\{D7B23B42-0C98-47CD-8A2A-DAC3072F53A1}_is1", package)
        self.assertIn('<Custom Action="RemoveOldSetup" After="InstallInitialize" Condition="OLDSETUPUNINSTALL AND NOT REMOVE" />', package)
        self.assertIn('Name="de.solvex.mychanneldeploy"', package)
        self.assertIn('<RemoveRegistryValue Root="HKCU" Key="Software\\Microsoft\\Windows\\CurrentVersion\\Run" Name="MyChannel Deploy" />', package)


if __name__ == "__main__":
    unittest.main()
