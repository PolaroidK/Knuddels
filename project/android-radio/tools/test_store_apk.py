"""Fehlende, alte und widersprüchliche Store-Inhalte müssen den Paketnachweis verhindern."""
import io
import struct
import unittest
import zipfile
from verify_store_apk import validate_apk


class StoreApkTest(unittest.TestCase):
    def setUp(self):
        self.expected = {"assets/store-icon.png": b"\x89PNG\r\n\x1a\n" + struct.pack(">I", 13) + b"IHDR" + struct.pack(">II", 512, 512),
                         "assets/changelog.txt": "- Grüße bleiben erhalten.\n".encode("utf-8"),
                         "assets/store-screenshots/01_start.webp": b"RIFF\x04\x00\x00\x00WEBP"}

    def archive(self, entries):
        result = io.BytesIO()
        with zipfile.ZipFile(result, "w") as archive:
            for name, content in entries.items():
                archive.writestr(name, content)
        result.seek(0)
        return result

    def test_correct_byte_bound_package(self):
        self.assertEqual(set(validate_apk(self.archive(self.expected), self.expected)), set(self.expected))

    def test_missing_metadata_is_rejected(self):
        entries = dict(self.expected)
        del entries["assets/changelog.txt"]
        with self.assertRaises(ValueError):
            validate_apk(self.archive(entries), self.expected)

    def test_old_removed_screenshot_is_rejected(self):
        entries = dict(self.expected, **{"assets/store-screenshots/02_old.webp": b"RIFFold"})
        with self.assertRaises(ValueError):
            validate_apk(self.archive(entries), self.expected)

    def test_old_description_cannot_survive_watch_build(self):
        entries = dict(self.expected, **{"assets/store-description.txt": b"Ungewollter Watch-Text"})
        with self.assertRaises(ValueError):
            validate_apk(self.archive(entries), self.expected)

    def test_changed_text_requires_updated_package(self):
        entries = dict(self.expected)
        entries["assets/changelog.txt"] = b"- Alter Stand"
        with self.assertRaises(ValueError):
            validate_apk(self.archive(entries), self.expected)

    def test_small_icon_is_rejected_even_when_bytes_match(self):
        entries = dict(self.expected)
        entries["assets/store-icon.png"] = entries["assets/store-icon.png"][:16] + struct.pack(">II", 64, 64)
        with self.assertRaises(ValueError):
            validate_apk(self.archive(entries), entries)

    def test_nested_assets_directory_is_rejected(self):
        entries = dict(self.expected, **{"assets/assets/changelog.txt": b"- Falscher Pfad"})
        with self.assertRaises(ValueError):
            validate_apk(self.archive(entries), self.expected)


if __name__ == "__main__":
    unittest.main()
