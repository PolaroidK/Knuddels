"""Den vollständigen Store-Vertrag direkt in einer fertigen App-/Wear-APK prüfen."""
import argparse
import hashlib
from pathlib import Path
import struct
import zipfile

ROOT = Path(__file__).resolve().parents[2]
BUILD = Path(__file__).resolve().parents[4] / "build/android-radio"


def expected_assets(root, module):
    generated = BUILD / module / "generated/store"
    expected = {
        "assets/changelog.txt": (generated / "changelog/changelog.txt").read_bytes(),
        "assets/store-icon.png": (root / "project/assets/icons/mischwerk-store.png").read_bytes(),
    }
    if module == "android":
        expected["assets/store-description.txt"] = (generated / "description/store-description.txt").read_bytes()
        screenshots = sorted((root / "project/android/screenshots").glob("*.webp"))
        if len(screenshots) != 6:
            raise ValueError("Die vollständige aktuelle Reihe mit sechs Store-Aufnahmen fehlt.")
        expected.update({"assets/store-screenshots/" + image.name: image.read_bytes() for image in screenshots})
    return expected


def validate_apk(apk, expected):
    with zipfile.ZipFile(apk) as archive:
        names = archive.namelist()
        if len(names) != len(set(names)):
            raise ValueError("Die APK enthält doppelte ZIP-Einträge.")
        store_names = {name for name in names if name in ("assets/changelog.txt", "assets/store-description.txt")
                       or name.startswith(("assets/store-icon.", "assets/store-screenshots/", "assets/assets/"))}
        if store_names != set(expected):
            raise ValueError("Fehlende oder unerwartete Store-Einträge: " + repr(store_names ^ set(expected)))
        for name, content in expected.items():
            if not content or archive.read(name) != content:
                raise ValueError("Veralteter oder abweichender APK-Inhalt: " + name)
            if name.endswith(".txt"):
                text = content.decode("utf-8")
                if not text.strip() or text.startswith("\ufeff"):
                    raise ValueError("Leerer Store-Text oder unerwartete UTF-8-BOM: " + name)
            elif name.endswith(".webp"):
                if len(content) < 12 or content[:4] != b"RIFF" or content[8:12] != b"WEBP":
                    raise ValueError("Ungültige Store-Aufnahme: " + name)
        icon = expected["assets/store-icon.png"]
        if len(icon) < 24 or icon[:8] != b"\x89PNG\r\n\x1a\n" or icon[12:16] != b"IHDR":
            raise ValueError("Das Store-Icon ist keine PNG-Datei.")
        width, height = struct.unpack(">II", icon[16:24])
        if width != height or width < 512:
            raise ValueError("Das Store-Icon ist nicht quadratisch oder zu klein.")
    return {name: hashlib.sha256(content).hexdigest() for name, content in expected.items()}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--module", required=True, choices=("android", "wear"))
    parser.add_argument("apk", type=Path)
    args = parser.parse_args()
    assets = expected_assets(ROOT, args.module)
    verified = validate_apk(args.apk, assets)
    print(f"Store-Assets in {args.module}: {len(verified)} Einträge bytegleich, Icon und Texte geprüft.")


if __name__ == "__main__":
    main()
