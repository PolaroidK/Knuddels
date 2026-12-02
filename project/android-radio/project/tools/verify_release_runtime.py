"""Optimierte Release-APKs ausschließlich in eigenen unsichtbaren Emulatoren prüfen."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import time
import xml.etree.ElementTree as ET
from remove_path import remove_path

ROOT = Path(__file__).resolve().parents[2]
PACKAGE = "de.solvex.radiomischwerk"


def release_version():
    """Liest die gemeinsame Produktversion wie Build-Release.ps1 aus gradle.properties."""
    lines = (ROOT / "project/gradle.properties").read_text(encoding="utf-8").splitlines()
    values = dict(line.split("=", 1) for line in lines if line.startswith(("release.versionName=", "release.versionCode=")))
    name = values.get("release.versionName", "").strip()
    code = values.get("release.versionCode", "").strip()
    if not name or not code.isdigit() or int(code) < 1:
        raise RuntimeError("Ungültige Release-Version in gradle.properties.")
    return name


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--module", choices=("android", "wear"), required=True)
    parser.add_argument("--apk", type=Path)
    parser.add_argument("--avd")
    parser.add_argument("--gpu", choices=("host", "swiftshader", "swangle", "software"))
    args = parser.parse_args()
    wear = args.module == "wear"
    suffix = "WATCH" if wear else "APP"
    apk = args.apk or ROOT / f"../../build/android-radio/dist/{args.module}/Radio MischWerk_{release_version()}_{suffix}.apk"
    if not apk.is_file():
        raise RuntimeError("Die zu prüfende Release-APK fehlt.")
    sdk = Path(os.environ.get("ANDROID_HOME") or os.environ.get("ANDROID_SDK_ROOT") or Path.home() / "AppData/Local/Android/Sdk")
    executable = ".exe" if os.name == "nt" else ""
    adb = str(sdk / "platform-tools" / ("adb" + executable))
    serial = "emulator-5590" if wear else "emulator-5588"
    if serial in subprocess.check_output([adb, "devices"], text=True):
        raise RuntimeError("Der eigene Emulatorport ist bereits belegt.")
    work = ROOT / "../../build/android-radio/r8-release-check" / args.module
    work.mkdir(parents=True, exist_ok=True)
    if (work / "result.json").exists():
        remove_path(work / "result.json")

    def android(*command, check=True):
        (work / "last-command.txt").write_text(" ".join(command), encoding="utf-8")
        result = subprocess.run([adb, "-s", serial, *command], capture_output=True, timeout=45)
        if check and result.returncode:
            (work / "command-error.log").write_bytes((f"Exit {result.returncode}: {' '.join(command)}\n").encode() + result.stdout + result.stderr)
            raise RuntimeError("Emulatorbefehl fehlgeschlagen; siehe command-error.log: " + command[0])
        return result

    def hierarchy(name):
        android("shell", "uiautomator", "dump", "--compressed", "/sdcard/release-check.xml")
        data = android("shell", "cat", "/sdcard/release-check.xml").stdout
        (work / f"{name}.xml").write_bytes(data)
        return ET.fromstring(data)

    def tap(tree, label, required=True):
        for node in tree.iter("node"):
            if label in (node.get("text"), node.get("content-desc")) and node.get("enabled") == "true":
                bounds = list(map(int, re.findall(r"\d+", node.get("bounds", ""))))
                if len(bounds) == 4 and bounds[2] > bounds[0] and bounds[3] > bounds[1]:
                    android("shell", "input", "tap", str((bounds[0] + bounds[2]) // 2), str((bounds[1] + bounds[3]) // 2))
                    time.sleep(1)
                    return True
        if required:
            raise RuntimeError("Bedienelement nicht erreichbar: " + label)
        return False

    def capture(name):
        (work / f"{name}.png").write_bytes(android("exec-out", "screencap", "-p").stdout)

    avd = args.avd or ("Codex_RadioWear_Verification" if wear else "Pixel_9_Pro_XL")
    gpu = args.gpu or ("host" if wear else "swiftshader")
    checks = []
    with (work / "emulator.log").open("w", encoding="utf-8") as log:
        process = subprocess.Popen([str(sdk / "emulator" / ("emulator" + executable)), "-avd", avd,
            "-port", serial.split("-")[1], "-read-only", "-no-window", "-no-snapshot", "-no-audio",
            "-no-boot-anim", "-gpu", gpu, "-feature", "-Vulkan", "-memory", "3072" if wear else "6144", "-cores", "2"],
            stdout=log, stderr=subprocess.STDOUT, creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0)
        try:
            deadline = time.monotonic() + 180
            while time.monotonic() < deadline:
                if process.poll() is not None:
                    raise RuntimeError("Der eigene Emulator konnte nicht starten.")
                if android("shell", "getprop", "sys.boot_completed", check=False).stdout.strip() == b"1":
                    break
                time.sleep(1)
            else:
                raise RuntimeError("Der eigene Emulator wurde nicht bereit.")
            for setting in ("animator_duration_scale", "transition_animation_scale", "window_animation_scale"):
                android("shell", "settings", "put", "global", setting, "0")
            android("shell", "settings", "put", "system", "screen_off_timeout", "600000")
            android("shell", "dumpsys", "battery", "unplug")
            android("shell", "input", "keyevent", "224")
            android("shell", "wm", "dismiss-keyguard")
            # Nur die eigene schreibgeschützte Instanz: mögliche Debug-Signatur entfernen.
            android("uninstall", PACKAGE, check=False)
            android("install", "--user", "0", "-r", str(apk.resolve()))
            android("logcat", "-c")
            if not wear:
                android("shell", "pm", "grant", PACKAGE, "android.permission.POST_NOTIFICATIONS")
            activity = ".presentation.MainActivity" if wear else ".MainActivity"
            android("shell", "am", "start", "-W", "-n", PACKAGE + "/" + activity)
            time.sleep(5)
            tree = hierarchy("initial")
            if not wear and tap(tree, "Zum Radio", required=False):
                tree = hierarchy("opened")
            if wear:
                deadline = time.monotonic() + 30
                while "Getrennt" not in ET.tostring(tree, encoding="unicode") and time.monotonic() < deadline:
                    time.sleep(1)
                    tree = hierarchy("initial")
                if "Getrennt" not in ET.tostring(tree, encoding="unicode"):
                    raise RuntimeError("Der ungekoppelte Watch-Player fehlt.")
                capture("player")
                android("shell", "input", "swipe", "300", "192", "80", "192", "300")
                time.sleep(1)
                tree = hierarchy("status")
                if "Handy nicht verbunden" not in ET.tostring(tree, encoding="unicode"):
                    raise RuntimeError("Die Watch-Statusseite fehlt.")
                capture("status")
                checks.extend(["Ungekoppelter Player", "Statusseite"])
            else:
                for label, name, expected in (("Das Team", "team", "Team"), ("Sendeplan", "schedule", "Woche"), ("Historie", "history", "Zuletzt gespielt"), ("Start", "player", "Radio abspielen")):
                    tap(tree, label)
                    tree = hierarchy(name)
                    if expected not in ET.tostring(tree, encoding="unicode"):
                        raise RuntimeError("Die erwartete Release-Ansicht fehlt: " + name)
                    capture(name)
                    checks.append(label)
                tap(tree, "Radio abspielen")
                time.sleep(8)
                tree = hierarchy("playing")
                capture("playing")
                sessions = android("shell", "dumpsys", "media_session").stdout.decode("utf-8", errors="replace")
                (work / "media-session.txt").write_text(sessions, encoding="utf-8")
                if "Radio stoppen" not in ET.tostring(tree, encoding="unicode"):
                    raise RuntimeError("Die Wiedergabe konnte nicht gestartet werden.")
                if PACKAGE not in sessions or not re.search(r"state=(?:PLAYING\()?3\b", sessions):
                    raise RuntimeError("Kein bestätigter PLAYING-Zustand der Release-Mediensitzung.")
                android("shell", "input", "keyevent", "KEYCODE_HOME")
                time.sleep(2)
                services = android("shell", "dumpsys", "activity", "services", PACKAGE).stdout.decode("utf-8", errors="replace")
                (work / "background-services.txt").write_text(services, encoding="utf-8")
                if "RadioPlaybackService" not in services or "isForeground=true" not in services:
                    raise RuntimeError("Der Hintergrunddienst fehlt.")
                android("shell", "am", "start", "-W", "-n", PACKAGE + "/" + activity)
                tap(hierarchy("resumed"), "Radio stoppen")
                stopped = ET.tostring(hierarchy("stopped"), encoding="unicode")
                if "Radio abspielen" not in stopped or "Radio stoppen" in stopped:
                    raise RuntimeError("Das Stoppen der Wiedergabe wurde nicht bestätigt.")
                checks.extend(["Live-Wiedergabe bestätigt", "Hintergrunddienst", "Stoppen nach Rückkehr"])
            if not android("shell", "pidof", PACKAGE, check=False).stdout.strip():
                raise RuntimeError("Der Release-Prozess läuft nicht mehr.")
            crashes = android("logcat", "-d", "-b", "crash").stdout
            (work / "crash.log").write_bytes(crashes)
            if b"FATAL EXCEPTION" in crashes or b"Fatal signal" in crashes:
                raise RuntimeError("Ein Absturz wurde im Emulator festgestellt.")
            (work / "result.json").write_text(json.dumps({"module": args.module, "apk": str(apk.resolve()), "sha256": hashlib.sha256(apk.read_bytes()).hexdigest(), "checks": checks, "physicalPairingTested": False}, ensure_ascii=False, indent=2), encoding="utf-8")
            print(args.module + ": " + ", ".join(checks) + "; kein Prozessabsturz.", flush=True)
        finally:
            # Diagnose darf einen ursprünglichen Start-/Prüffehler nicht verdecken.
            for command, filename in ((["logcat", "-d", "-t", "3000"], "logcat.log"), (["emu", "kill"], None)):
                if process.poll() is not None:
                    break
                try:
                    result = android(*command, check=False)
                    if filename:
                        (work / filename).write_bytes(result.stdout)
                except subprocess.TimeoutExpired:
                    pass
            try:
                process.wait(timeout=15)
            except subprocess.TimeoutExpired:
                process.terminate()
            (work / "emulator-exit.txt").write_text(str(process.poll()), encoding="utf-8")


if __name__ == "__main__":
    main()
