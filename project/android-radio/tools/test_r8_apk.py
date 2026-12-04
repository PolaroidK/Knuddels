"""Fehlende Optimierung und veraltete Mapping-Dateien müssen die Freigabe sperren."""
import json
from pathlib import Path
import tempfile
import unittest
import zipfile
from verify_r8_apk import validate


class R8ApkTest(unittest.TestCase):
    def fixture(self, root, marker_id="current", mode="full"):
        (root / "mapping.txt").write_text("# compiler: R8\n# pg_map_id: current\n", encoding="utf-8")
        (root / "configuration.txt").write_text("-allowaccessmodification\n", encoding="utf-8")
        (root / "resources.txt").write_text("drawable:icon reachable from manifest\nstring:unused is not reachable.\n", encoding="utf-8")
        marker = {"compilation-mode": "release", "r8-mode": mode, "pg-map-id": marker_id}
        apk = root / "app.apk"
        with zipfile.ZipFile(apk, "w") as archive:
            archive.writestr("classes.dex", b"dex\n~~R8" + json.dumps(marker).encode() + b"\x00")
        return apk

    def test_matching_release(self):
        with tempfile.TemporaryDirectory() as area:
            root = Path(area)
            self.assertEqual(validate(self.fixture(root), root)["unreachableResources"], 1)

    def test_stale_mapping(self):
        with tempfile.TemporaryDirectory() as area:
            root = Path(area)
            with self.assertRaisesRegex(ValueError, "passt nicht"):
                validate(self.fixture(root, marker_id="another-build"), root)

    def test_non_full_mode(self):
        with tempfile.TemporaryDirectory() as area:
            root = Path(area)
            with self.assertRaisesRegex(ValueError, "passt nicht"):
                validate(self.fixture(root, mode="compatibility"), root)

    def test_disabled_optimization(self):
        with tempfile.TemporaryDirectory() as area:
            root = Path(area)
            apk = self.fixture(root)
            (root / "configuration.txt").write_text("-dontoptimize\n", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "pauschal"):
                validate(apk, root)

    def test_missing_resource_evidence(self):
        with tempfile.TemporaryDirectory() as area:
            root = Path(area)
            apk = self.fixture(root)
            (root / "resources.txt").write_text("", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "Ressourcen"):
                validate(apk, root)


if __name__ == "__main__":
    unittest.main()
