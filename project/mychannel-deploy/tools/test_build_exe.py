"""tools/build_exe.py: kontenfreie Paketierung, Fehlerbehandlung und Bestandsschutz prüfen."""
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from contextlib import ExitStack
from unittest import mock

AREA_ROOT = Path(__file__).resolve().parents[1]
BUILD_ROOT = AREA_ROOT.parents[1] / "build" / "mychannel-deploy"
sys.path.insert(0, str(AREA_ROOT / "tools"))
spec = importlib.util.spec_from_file_location("builder", AREA_ROOT / "tools/build_exe.py")
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)


class PackagingTests(unittest.TestCase):
    def setUp(self):
        fixtures = BUILD_ROOT / "test-fixtures"
        fixtures.mkdir(parents=True, exist_ok=True)
        self.root = Path(tempfile.mkdtemp(prefix="packaging-", dir=fixtures))
        self.addCleanup(lambda: builder.remove_path(self.root, fixtures))
        self.source = self.root / "src"
        self.source.mkdir(parents=True)
        (self.source / "App.cs").write_bytes(b"// Testquelle\n")
        (self.source.parent / "Directory.Build.props").write_text("<Project><PropertyGroup><Version>1.0</Version><ReleaseAsset>MyChannel-Deploy-$(Version).msi</ReleaseAsset></PropertyGroup></Project>", encoding="utf-8")
        self.build = self.root / "build"
        self.output = self.build / "dist"
        self.stack = ExitStack()
        self.addCleanup(self.stack.close)
        for name, value in {"AREA_ROOT": self.root, "REPOSITORY_ROOT": self.root, "SOURCE_ROOT": self.source,
                            "BUILD_ROOT": self.build, "INSTALLER_PROJECT": self.root / "installer/App.Installer.wixproj"}.items():
            self.stack.enter_context(mock.patch.object(builder, name, value))
        self.stack.enter_context(mock.patch.object(builder, "installer_version", return_value="1.0"))
        self.stack.enter_context(mock.patch.object(builder, "build_installer", side_effect=self.installer))
        self.process = mock.Mock()
        self.process.run.side_effect = self.command
        self.stack.enter_context(mock.patch.object(builder, "subprocess", self.process))

    def installer(self, output):
        output.mkdir(parents=True)
        result = output / "MyChannel-Deploy-1.0.msi"
        result.write_bytes(b"synthetischer Installer")
        return result

    def command(self, args, **kwargs):
        self.assertFalse(any("BundledProfileFile" in arg for arg in args))
        return subprocess.CompletedProcess(args, 0)

    def build_release(self, *args):
        with mock.patch.object(sys, "argv", ["build_exe.py", *args]):
            builder.main()

    def previous(self):
        self.output.mkdir(parents=True, exist_ok=True)
        (self.output / "MyChannel-Deploy-1.0.msi").write_bytes(b"vorheriger Installer")
        (self.output / "release-manifest.json").write_bytes(b"vorheriger Nachweis")

    def assert_previous(self):
        self.assertEqual((self.output / "MyChannel-Deploy-1.0.msi").read_bytes(), b"vorheriger Installer")
        self.assertEqual((self.output / "release-manifest.json").read_bytes(), b"vorheriger Nachweis")

    def test_profile_embedding_options_are_rejected_before_build(self):
        for args in [("--embed-profiles",), ("--include-local-profiles",), ("--ftp-file", "private.md")]:
            with self.assertRaises(SystemExit): self.build_release(*args)
        self.process.run.assert_not_called()

    def test_release_is_profile_free_and_workspace_is_removed(self):
        self.build_release()
        self.assertFalse(builder.verify_release(self.output)["embeddedProfiles"])
        self.assertEqual(list(self.build.glob("package-*")), [])

    def test_failed_build_preserves_both_previous_files(self):
        self.previous()
        self.process.run.side_effect = subprocess.CalledProcessError(1, ["dotnet", "build"])
        with self.assertRaises(subprocess.CalledProcessError): self.build_release()
        self.assert_previous()

    def test_copy_failure_preserves_both_previous_files(self):
        self.previous()
        with mock.patch.object(builder.shutil, "copy2", side_effect=OSError("Kopierfehler")):
            with self.assertRaises(OSError): self.build_release()
        self.assert_previous()
        self.assertFalse(list(self.build.glob(".dist.stage-*")))

    def test_final_rename_failure_restores_previous_pair(self):
        self.previous()
        rename = Path.rename
        def fail_stage(path, target):
            if ".stage-" in path.name: raise OSError("Umbenennen fehlgeschlagen")
            return rename(path, target)
        with mock.patch.object(Path, "rename", fail_stage):
            with self.assertRaises(OSError): self.build_release()
        self.assert_previous()

    def test_foreign_output_files_are_preserved(self):
        self.previous()
        (self.output / "fremde-datei.txt").write_bytes(b"erhalten")
        with self.assertRaisesRegex(ValueError, "fremde"): self.build_release()
        self.assert_previous()
        self.assertEqual((self.output / "fremde-datei.txt").read_bytes(), b"erhalten")

    def test_embedded_profile_manifest_cannot_pass_verification(self):
        self.build_release()
        manifest = self.output / "release-manifest.json"
        data = json.loads(manifest.read_text()); data["embeddedProfiles"] = True
        manifest.write_text(json.dumps(data))
        with self.assertRaisesRegex(ValueError, "Zugangsdaten"): builder.verify_release(self.output)

    def test_changed_source_invalidates_existing_release(self):
        self.build_release()
        (self.source / "App.cs").write_bytes(b"// Andere Quelle\n")
        with self.assertRaisesRegex(ValueError, "Build-Eingaben"): builder.verify_release(self.output)

    def test_line_endings_do_not_invalidate_same_source(self):
        self.build_release()
        (self.source / "App.cs").write_bytes(b"// Testquelle\r\n")
        builder.verify_release(self.output)

    def test_changed_installer_is_rejected(self):
        self.build_release()
        (self.output / "MyChannel-Deploy-1.0.msi").write_bytes(b"ersetzt")
        with self.assertRaisesRegex(ValueError, "Prüfsumme"): builder.verify_release(self.output)

    def test_incorrect_installer_version_preserves_previous_pair(self):
        self.previous()
        with mock.patch.object(builder, "installer_version", return_value="2.0"):
            with self.assertRaisesRegex(ValueError, "Installer-Version"): self.build_release()
        self.assert_previous()

    def test_previous_setup_in_output_is_replaced(self):
        self.output.mkdir(parents=True)
        (self.output / "MyChannel Deploy Setup.exe").write_bytes(b"Setup bis Version 1.1")
        self.build_release()
        self.assertEqual(sorted(p.name for p in self.output.iterdir()), ["MyChannel-Deploy-1.0.msi", "release-manifest.json"])

    def test_manifest_for_other_asset_is_rejected(self):
        self.build_release()
        manifest = self.output / "release-manifest.json"
        data = json.loads(manifest.read_text()); data["asset"] = "MyChannel-Deploy-0.9.msi"
        manifest.write_text(json.dumps(data))
        with self.assertRaisesRegex(ValueError, "ReleaseAsset"): builder.verify_release(self.output)


if __name__ == "__main__":
    unittest.main()
