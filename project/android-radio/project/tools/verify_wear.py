"""Wear-OS-Abnahme mit synthetischen Daten auf einer eigenen unsichtbaren AVD-Instanz."""
import argparse
import shutil
import os
from pathlib import Path
import tempfile
import subprocess
import time
import re
import xml.etree.ElementTree as ET
from remove_path import remove_path

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / "../../build/android-radio/wear-verification"

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--avd", default="Codex_RadioWear_Verification")
    args = parser.parse_args()
    sdk = Path(os.environ.get("ANDROID_HOME") or os.environ.get("ANDROID_SDK_ROOT") or Path.home() / "AppData/Local/Android/Sdk")
    suffix = ".exe" if os.name == "nt" else ""
    adb = str(sdk / "platform-tools" / ("adb" + suffix))
    emulator = str(sdk / "emulator" / ("emulator" + suffix))
    serial = "emulator-5586"
    if serial in subprocess.check_output([adb, "devices"], text=True):
        raise RuntimeError("Der eigene Wear-Prüfport 5586 ist belegt; vorhandene Instanz bleibt unverändert.")
    WORK.mkdir(parents=True, exist_ok=True)
    def android(*command, **kwargs):
        try:
            return subprocess.run([adb, "-s", serial, *command], check=True, capture_output=True, timeout=120, **kwargs)
        except subprocess.CalledProcessError as error:
            output = error.stdout if isinstance(error.stdout, bytes) else (error.stdout or "").encode("utf-8")
            errors = error.stderr if isinstance(error.stderr, bytes) else (error.stderr or "").encode("utf-8")
            (WORK / "command-error.log").write_bytes(output + errors)
            for arguments, filename in [(["exec-out", "screencap", "-p"], "failed-app-start.png"),
                                        (["logcat", "-d", "-t", "300"], "command-logcat.log")]:
                try:
                    diagnostics = subprocess.run([adb, "-s", serial, *arguments], capture_output=True, timeout=15)
                    if diagnostics.returncode == 0: (WORK / filename).write_bytes(diagnostics.stdout)
                except subprocess.TimeoutExpired:
                    pass  # Der ursprüngliche Befehlsfehler wird weiterhin unverändert ausgelöst.

            raise
    with (WORK / "emulator.log").open("w", encoding="utf-8") as log:
        process = subprocess.Popen([emulator, "-avd", args.avd, "-port", "5586", "-read-only", "-no-snapshot",
            "-no-window", "-no-audio", "-no-boot-anim", "-gpu", "swiftshader", "-memory", "2048"],
            stdout=log, stderr=subprocess.STDOUT, creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0)
        try:
            deadline = time.monotonic() + 150
            while time.monotonic() < deadline:
                if process.poll() is not None: raise RuntimeError("Wear-Emulator konnte nicht starten.")
                ready = subprocess.run([adb, "-s", serial, "shell", "getprop", "sys.boot_completed"], capture_output=True, text=True, timeout=10)
                if ready.stdout.strip() == "1": break
                time.sleep(1)
            else: raise RuntimeError("Wear-Emulator nicht rechtzeitig bereit.")
            features = android("shell", "pm", "list", "features", text=True, encoding="utf-8").stdout
            if "android.hardware.type.watch" not in features: raise RuntimeError("Keine Wear-OS-Instanz.")
            android("shell", "settings", "put", "system", "screen_off_timeout", "600000")
            android("shell", "settings", "put", "global", "stay_on_while_plugged_in", "7")
            android("shell", "dumpsys", "battery", "unplug")
            android("shell", "input", "keyevent", "224")
            package = "de.solvex.radiomischwerk.feature.playerwearui.test"
            android("install", "-r", "-t", str(ROOT / "../../build/android-radio/player-wear-ui/outputs/apk/androidTest/debug/player-wear-ui-debug-androidTest.apk"))
            android("shell", "pm", "clear", package)
            result = android("shell", "am", "instrument", "-w", "-r", "-e", "class",
                "de.solvex.radiomischwerk.feature.playerwearui.WearPlayerBehaviorTest",
                package + "/androidx.test.runner.AndroidJUnitRunner", text=True)
            (WORK / "native-tests.log").write_text(result.stdout + result.stderr, encoding="utf-8")
            test_source = ROOT / "project/feature/player-wear-ui/src/androidTest/java/de/solvex/radiomischwerk/feature/playerwearui/WearPlayerBehaviorTest.kt"
            expected = len(re.findall(r"@Test\s+fun\s", test_source.read_text(encoding="utf-8")))
            if f"OK ({expected} tests)" not in result.stdout or "FAILURES" in result.stdout:
                raise RuntimeError("Wear-Funktionsprüfungen fehlgeschlagen; siehe native-tests.log.")
            staging = Path(tempfile.mkdtemp(prefix="captured-", dir=WORK))
            android("pull", f"/sdcard/Android/data/{package}/files/screenshots/.", str(staging))
            names = ["wear-buffering.png", "wear-disconnected.png", "wear-disconnected-details.png", "wear-ambient.png", "wear-large-font.png", "wear-large-font-wish.png"]
            for name in names:
                if not (staging / name).read_bytes().startswith(b"\x89PNG\r\n\x1a\n"):
                    raise RuntimeError("Ungültige Wear-Aufnahme: " + name)
            android("install", "-r", str(ROOT / "../../build/android-radio/wear/outputs/apk/debug/wear-debug.apk"))
            # Für die native Hierarchieaufnahme Systemanimationen auf dieser kurzlebigen Instanz anhalten.
            android("shell", "settings", "put", "global", "animator_duration_scale", "0")
            # Die Wear-Ladeuhr darf die reguläre App-Abnahme nicht verdecken.
            android("shell", "input", "keyevent", "224")
            android("shell", "wm", "dismiss-keyguard")
            android("shell", "input", "keyevent", "4")
            android("shell", "am", "start", "-W", "-n", "de.solvex.radiomischwerk/.presentation.MainActivity")
            time.sleep(3)
            android("shell", "uiautomator", "dump", "/sdcard/wear-verification.xml")
            hierarchy = android("shell", "cat", "/sdcard/wear-verification.xml", text=True, encoding="utf-8").stdout
            deadline = time.monotonic() + 20
            while "Getrennt" not in hierarchy and time.monotonic() < deadline:
                time.sleep(1)
                android("shell", "uiautomator", "dump", "/sdcard/wear-verification.xml")
                hierarchy = android("shell", "cat", "/sdcard/wear-verification.xml", text=True, encoding="utf-8").stdout
            (WORK / "installed-app-main.xml").write_text(hierarchy, encoding="utf-8")
            if "Getrennt" not in hierarchy:
                (WORK / "failed-app-start.png").write_bytes(android("exec-out", "screencap", "-p").stdout)
                raise RuntimeError("Ungekoppelter Hauptbildschirm nicht bestätigt.")
            (staging / "wear-app-disconnected.png").write_bytes(android("exec-out", "screencap", "-p").stdout)
            android("shell", "input", "swipe", "300", "192", "80", "192", "300")
            time.sleep(0.5)
            android("shell", "uiautomator", "dump", "/sdcard/wear-verification.xml")
            hierarchy = android("shell", "cat", "/sdcard/wear-verification.xml", text=True, encoding="utf-8").stdout
            (WORK / "installed-app.xml").write_text(hierarchy, encoding="utf-8")
            if "Handy nicht verbunden" not in hierarchy: raise RuntimeError("Ungekoppelte Statusseite nicht bestätigt.")
            (staging / "wear-app-status.png").write_bytes(android("exec-out", "screencap", "-p").stdout)
            target = ROOT / "project/docs/screenshots/wear"
            # Nur die in der Dokumentation verwendete Vorschau wird versioniert.
            documented = WORK / "documented"
            if documented.exists(): remove_path(documented)
            documented.mkdir()
            shutil.copy2(staging / "wear-buffering.png", documented / "wear-buffering.png")
            backup = WORK / "previous"
            if backup.exists(): remove_path(backup)
            if target.exists(): target.rename(backup)
            try: documented.rename(target)
            except BaseException:
                if backup.exists(): backup.rename(target)
                raise
            if backup.exists(): remove_path(backup)
            print(f"{expected} native Wear-Prüfungen, sechs synthetische Ansichten und zwei reguläre App-Aufnahmen geprüft.", flush=True)
        finally:
            subprocess.run([adb, "-s", serial, "emu", "kill"], capture_output=True, timeout=10)
            try: process.wait(timeout=15)
            except subprocess.TimeoutExpired: process.terminate()

if __name__ == "__main__": main()
