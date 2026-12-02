"""Echte App-Reiter aufnehmen und als kleinen Store-Bildsatz bereitstellen."""
from pathlib import Path
import re
import subprocess
import tempfile
from PIL import Image
from remove_path import remove_path

ROOT = Path(__file__).resolve().parents[2]
PAGES = [("start", "01_start.webp"), ("team", "02_team.webp"),
         ("wunschbox", "03_wunschbox.webp"), ("sendeplan", "04_sendeplan.webp"),
         ("historie", "05_historie.webp"), ("hoerercharts", "06_chartstuermer.webp")]


def capture_pages(adb, serial, staging):
    """Nur die vom Aufrufer gestartete unsichtbare Emulatorinstanz verwenden."""
    if not re.fullmatch(r"emulator-\d+", serial):
        raise RuntimeError("Store-Aufnahmen benötigen einen ausdrücklich ausgewählten Emulator.")
    for folder in ["debug", "androidTest/debug"]:
        apks = list((ROOT / "../../build/android-radio/android/outputs/apk" / folder).glob("*.apk"))
        if len(apks) != 1:
            raise RuntimeError("Keine eindeutige App-/Test-APK für " + folder)
        subprocess.run([adb, "-s", serial, "install", "-r", "-t", "--user", "0", str(apks[0])], check=True)
    for route, _ in PAGES:
        subprocess.run([adb, "-s", serial, "shell", "pm", "clear", "--user", "0", "de.solvex.radiomischwerk"], check=True)
        result = subprocess.run([adb, "-s", serial, "shell", "am", "instrument", "-w", "-r",
            "-e", "class", "de.solvex.radiomischwerk.NavigationScreenshotTest",
            "-e", "captureScreenshots", "true", "-e", "screenshotRoute", route,
            "de.solvex.radiomischwerk.test/de.solvex.radiomischwerk.PlaybackTestRunner"],
            capture_output=True, text=True, encoding="utf-8", timeout=120)
        (staging / (route + ".log")).write_text(result.stdout + result.stderr, encoding="utf-8")
        print(result.stdout, flush=True)
        if result.returncode or "OK (1 test)" not in result.stdout or "FAILURES" in result.stdout:
            raise RuntimeError("Store-Aufnahme fehlgeschlagen: " + route)
        subprocess.run([adb, "-s", serial, "pull",
            f"/sdcard/Android/data/de.solvex.radiomischwerk/files/screenshots/android-{route}.png",
            str(staging / f"android-{route}.png")], check=True)


def export_store_images(source):
    """Erst alle sechs echten Aufnahmen prüfen, dann die vollständige Reihe ersetzen."""
    work = ROOT / "../../build/android-radio/screenshots"
    work.mkdir(parents=True, exist_ok=True)
    staging = Path(tempfile.mkdtemp(prefix="store-webp-", dir=work))
    target = ROOT / "project/android/screenshots"
    backup = work / "previous-store"
    if not staging.resolve().is_relative_to(work.resolve()) or not target.resolve().is_relative_to((ROOT / "project").resolve()):
        raise RuntimeError("Ungültiger Store-Aufnahmebereich.")
    try:
        for route, filename in PAGES:
            with Image.open(source / f"android-{route}.png") as image:
                image.load()
                if image.width < 320 or image.height <= image.width:
                    raise RuntimeError("Ungültige Hochformataufnahme: " + route)
                image.convert("RGB").save(staging / filename, "WEBP", quality=90)
            with Image.open(staging / filename) as check:
                check.load()
                if check.format != "WEBP":
                    raise RuntimeError("Store-Bild ist kein WEBP.")
        if backup.exists():
            remove_path(backup)
        if target.exists():
            target.rename(backup)
        try:
            staging.rename(target)
        except BaseException:
            if backup.exists():
                backup.rename(target)
            raise
        if backup.exists():
            remove_path(backup)
    finally:
        if staging.exists():
            remove_path(staging)
    print("Sechs echte Store-Aufnahmen als WEBP mit Qualität 90 bereitgestellt.", flush=True)
