"""Echte Compose-Aufnahmen mit synthetischen Daten, ohne aktiven Desktop."""
import argparse
import os
import re
from pathlib import Path
import shutil
import subprocess
import tempfile
import time
from remove_path import remove_path
from store_screenshots import capture_pages, export_store_images

PROJECT = Path(__file__).resolve().parents[1]
ROOT = PROJECT
WORK = ROOT / "../../build/android-radio/screenshots"
TARGET = PROJECT / "docs/screenshots/android"
# Nur diese in der Dokumentation verwendeten Bilder werden versioniert; alle übrigen Aufnahmen sind Prüfnachweise.
DOCUMENTED = ["android-player.png", "android-refined-autodj.png", "profile-empty-paragraphs.png"]
# Die Wear-Spieleransicht geht als Store-Bild in die Watch-APK (Baustein android-store-inhalte).
WEAR_STORE = PROJECT / "docs/screenshots/store/wear/01_player.png"


def verify_content_roundtrip():
    result = subprocess.run(["node", str(PROJECT / "tools/test-android-content.cjs")],
                            cwd=ROOT, capture_output=True, text=True, encoding="utf-8", timeout=400)
    (ROOT / "../../build/android-radio/android-content-firebase.log").write_text(result.stdout + result.stderr, encoding="utf-8")
    if result.returncode != 0:
        raise RuntimeError("Nativer Firebase-Rundlauf fehlgeschlagen; siehe build/android-radio/android-content-firebase.log.")


def capture_dialog_matrix(adb, serial, package, staging):
    """Dialoge besitzen ein eigenes Android-Fenster: echte Gerätekonfiguration statt nur Compose-Constraints."""
    import hashlib
    cases = [("small", 960, 1920, 480, "1.0"), ("normal", 1236, 2745, 480, "1.0"),
             ("landscape", 2400, 1080, 480, "1.0"), ("tablet", 1600, 2560, 320, "1.0"),
             ("large-font", 1080, 2400, 480, "1.8"), ("small-large-font", 960, 1920, 480, "1.8")]
    hashes = set()
    try:
        for name, width, height, density, font in cases:
            for command in [["wm", "size", f"{width}x{height}"], ["wm", "density", str(density)],
                            ["settings", "put", "system", "font_scale", font]]:
                subprocess.run([adb, "-s", serial, "shell"] + command, check=True, capture_output=True)
            result = subprocess.run([adb, "-s", serial, "shell", "am", "instrument", "-w", "-r",
                "-e", "class", "de.solvex.radiomischwerk.feature.playerui.DesignPolishTest#timerDialogAndLongDetailsRemainReachableInTheCurrentDeviceConfiguration",
                "-e", "captureScreenshots", "true", "-e", "designDeviceCase", name,
                package + "/androidx.test.runner.AndroidJUnitRunner"], capture_output=True, text=True, encoding="utf-8", timeout=150)
            (WORK / ("dialog-" + name + ".log")).write_text(result.stdout + result.stderr, encoding="utf-8")
            if result.returncode != 0 or "OK (1 test)" not in result.stdout or "FAILURES" in result.stdout:
                raise RuntimeError("Native Dialogkonfiguration fehlgeschlagen: " + name)
            for kind in ["timer", "profile", "info"] + (["player"] if name in ["large-font", "small-large-font"] else []):
                filename = f"android-polish-{kind}-{name}.png"
                subprocess.run([adb, "-s", serial, "pull", f"/sdcard/Android/data/{package}/files/screenshots/{filename}", str(staging / filename)], check=True)
                data = (staging / filename).read_bytes()
                if not data.startswith(b"\x89PNG\r\n\x1a\n"):
                    raise RuntimeError("Ungültige Dialogaufnahme: " + filename)
                if kind == "timer":
                    hashes.add(hashlib.sha256(data).hexdigest())
            print("Native Dialoge geprüft: " + name, flush=True)
    finally:
        for command in [["wm", "size", "reset"], ["wm", "density", "reset"], ["settings", "put", "system", "font_scale", "1.0"]]:
            subprocess.run([adb, "-s", serial, "shell"] + command, check=True, capture_output=True)
    if len(hashes) < 4:
        raise RuntimeError("Die nativen Dialogkonfigurationen erzeugen keine unterscheidbaren Ansichten.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--avd", default="Pixel_9_Pro_XL")
    parser.add_argument("--store-only", action="store_true",
                        help="Die sechs Store-Reiter frisch aufnehmen; den umfassenden Dokumentationslauf nicht wiederholen.")
    parser.add_argument("--content-only", action="store_true",
                        help="Nur den nativen Firebase-Rundlauf auf eigener unsichtbarer Instanz prüfen.")
    parser.add_argument("--check-content-firebase", action="store_true",
                        help="Zusätzlich den nativen Inhaltsrundlauf mit lokalen Firebase-Emulatoren prüfen (Node 22).")
    args = parser.parse_args()
    sdk = Path(os.environ.get("ANDROID_HOME") or os.environ.get("ANDROID_SDK_ROOT") or
               Path.home() / "AppData/Local/Android/Sdk")
    suffix = ".exe" if os.name == "nt" else ""
    adb = str(sdk / "platform-tools" / ("adb" + suffix))
    emulator = str(sdk / "emulator" / ("emulator" + suffix))
    # Fester eigener Port; bestehende Geräte weder übernehmen noch verändern.
    serial = "emulator-5582"
    devices = subprocess.check_output([adb, "devices"], text=True, encoding="utf-8")
    if serial in devices:
        raise RuntimeError("Screenshot-Port 5582 ist bereits belegt.")
    WORK.mkdir(parents=True, exist_ok=True)
    with (WORK / "emulator.log").open("w", encoding="utf-8") as log:
        process = subprocess.Popen([emulator, "-avd", args.avd, "-read-only", "-no-window",
            "-no-audio", "-no-snapshot", "-no-boot-anim", "-memory", "6144", "-port", "5582"], stdout=log, stderr=log,
            creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0)
        try:
            deadline = time.monotonic() + 180
            while time.monotonic() < deadline:
                if process.poll() is not None:
                    raise RuntimeError("Emulatorstart fehlgeschlagen; siehe build/android-radio/screenshots/emulator.log.")
                result = subprocess.run([adb, "-s", serial, "shell", "getprop", "sys.boot_completed"],
                    capture_output=True, text=True, encoding="utf-8", timeout=10)
                if result.stdout.strip() == "1":
                    break
                time.sleep(2)
            else:
                raise TimeoutError("Emulator nicht innerhalb von 180 Sekunden bereit.")
            # Feste Render-Konfiguration nur für diese kurzlebige Aufnahmeinstanz.
            # Die App und die Konfiguration des vorhandenen AVD bleiben unverändert.
            subprocess.run([adb, "-s", serial, "shell", "setprop", "debug.hwui.renderer", "skiagl"], check=True)
            subprocess.run([adb, "-s", serial, "shell", "setprop", "debug.hwui.use_partial_updates", "false"], check=True)
            subprocess.run([adb, "-s", serial, "shell", "input", "keyevent", "KEYCODE_WAKEUP"], check=True)
            subprocess.run([adb, "-s", serial, "shell", "wm", "dismiss-keyguard"], check=True)
            subprocess.run([adb, "-s", serial, "shell", "svc", "power", "stayon", "true"], check=True)
            if args.content_only:
                for folder in ["debug", "androidTest/debug"]:
                    apks = list((ROOT / "../../build/android-radio/app/outputs/apk" / folder).glob("*.apk"))
                    if len(apks) != 1:
                        raise RuntimeError("Keine eindeutige App-/Test-APK für den Firebase-Rundlauf.")
                    subprocess.run([adb, "-s", serial, "install", "-r", "-t", str(apks[0])], check=True)
                verify_content_roundtrip()
                print("Nativer Firebase-Rundlauf auf eigener unsichtbarer Android-Instanz bestanden.", flush=True)
                return
            staging = Path(tempfile.mkdtemp(prefix="captured-", dir=WORK))
            if args.store_only:
                capture_pages(adb, serial, staging)
                export_store_images(staging)
                print("Frische synthetische Store-Aufnahmen im unsichtbaren Emulator vollständig geprüft.", flush=True)
                return
            for module, package, name in [
                ("player-ui", "de.solvex.radiomischwerk.feature.playerui.test", "android-player.png"),
                ("player-wear-ui", "de.solvex.radiomischwerk.feature.playerwearui.test", "wear-player.png"),
            ]:
                apks = list((ROOT / "../../build/android-radio" / module / "outputs/apk/androidTest/debug").glob("*.apk"))
                if len(apks) != 1:
                    raise RuntimeError("Keine eindeutige Test-APK für " + module)
                subprocess.run([adb, "-s", serial, "install", "-r", "-t", str(apks[0])], check=True)
                result = subprocess.run([adb, "-s", serial, "shell", "am", "instrument", "-w", "-r",
                    "-e", "class", "de.solvex.radiomischwerk.screenshots.StoreScreenshotTest",
                    "-e", "captureScreenshots", "true", package + "/androidx.test.runner.AndroidJUnitRunner"],
                    capture_output=True, text=True, encoding="utf-8", check=True, timeout=90)
                print(result.stdout, flush=True)
                if "OK (1 test)" not in result.stdout or "FAILURES" in result.stdout:
                    crash = subprocess.run([adb, "-s", serial, "logcat", "-d"],
                        capture_output=True, timeout=15)
                    (WORK / (module + "-crash.log")).write_bytes(crash.stdout + crash.stderr)
                    raise RuntimeError("Aufnahmetest fehlgeschlagen: " + module)
                subprocess.run([adb, "-s", serial, "pull",
                    f"/sdcard/Android/data/{package}/files/screenshots/{name}", str(staging / name)], check=True)
                if not (staging / name).read_bytes().startswith(b"\x89PNG\r\n\x1a\n"):
                    raise RuntimeError("Ungültige PNG-Aufnahme: " + name)
                if module == "player-ui":
                    cache_result = subprocess.run([adb, "-s", serial, "shell", "am", "instrument", "-w", "-r",
                        "-e", "class", "de.solvex.radiomischwerk.feature.playerui.PublicRadioPageCacheTest",
                        "-e", "captureScreenshots", "true", package + "/androidx.test.runner.AndroidJUnitRunner"],
                        capture_output=True, text=True, encoding="utf-8", check=True, timeout=90)
                    print(cache_result.stdout, flush=True)
                    if "OK (4 tests)" not in cache_result.stdout:
                        crash = subprocess.run([adb, "-s", serial, "logcat", "-d"], capture_output=True, timeout=15)
                        (WORK / "public-data-crash.log").write_bytes(crash.stdout + crash.stderr)
                        raise RuntimeError("Aufnahmen der zwischengespeicherten Seiten fehlgeschlagen")
                    startup_result = subprocess.run([adb, "-s", serial, "shell", "am", "instrument", "-w", "-r",
                        "-e", "class", "de.solvex.radiomischwerk.feature.playerui.StartupPresentationTest",
                        "-e", "captureScreenshots", "true", package + "/androidx.test.runner.AndroidJUnitRunner"],
                        capture_output=True, text=True, encoding="utf-8", check=True, timeout=90)
                    print(startup_result.stdout, flush=True)
                    if "OK (5 tests)" not in startup_result.stdout:
                        raise RuntimeError("Aufnahme der neuen Startszene fehlgeschlagen")
                    try:
                        matrix_result = subprocess.run([adb, "-s", serial, "shell", "am", "instrument", "-w", "-r",
                            "-e", "class", "de.solvex.radiomischwerk.feature.playerui.ContentLayoutTest",
                            "-e", "captureScreenshots", "true", package + "/androidx.test.runner.AndroidJUnitRunner"],
                            capture_output=True, text=True, encoding="utf-8", check=True, timeout=180)
                    except subprocess.TimeoutExpired as error:
                        (WORK / "content-layout-timeout.log").write_bytes((error.stdout or b"") + (error.stderr or b""))
                        diagnostics = subprocess.run([adb, "-s", serial, "logcat", "-d"], capture_output=True, timeout=15)
                        (WORK / "content-layout-timeout-logcat.log").write_bytes(diagnostics.stdout + diagnostics.stderr)
                        raise
                    print(matrix_result.stdout, flush=True)
                    matrix_source = PROJECT / "core-player-ui/src/androidTest/java/de/solvex/radiomischwerk/feature/playerui/ContentLayoutTest.kt"
                    matrix_count = len(re.findall(r"@Test\s+fun\s", matrix_source.read_text(encoding="utf-8")))
                    if f"OK ({matrix_count} tests)" not in matrix_result.stdout or "FAILURES" in matrix_result.stdout:
                        raise RuntimeError("Native Inhalts- und Größenprüfung fehlgeschlagen")
                    profile_capture = staging / "profile-empty-paragraphs.png"
                    subprocess.run([adb, "-s", serial, "pull",
                        f"/sdcard/Android/data/{package}/files/screenshots/android-profile-empty-paragraphs.png",
                        str(profile_capture)], check=True)
                    if not profile_capture.read_bytes().startswith(b"\x89PNG\r\n\x1a\n"):
                        raise RuntimeError("Ungültige Aufnahme des Profils ohne Leerflächen.")
                    polish_result = subprocess.run([adb, "-s", serial, "shell", "am", "instrument", "-w", "-r",
                        "-e", "class", "de.solvex.radiomischwerk.feature.playerui.DesignPolishTest",
                        "-e", "captureScreenshots", "true", package + "/androidx.test.runner.AndroidJUnitRunner"],
                        capture_output=True, text=True, encoding="utf-8", check=True, timeout=240)
                    print(polish_result.stdout, flush=True)
                    if "OK (3 tests)" not in polish_result.stdout or "FAILURES" in polish_result.stdout:
                        raise RuntimeError("Timer-, Dialog- und Lesbarkeitsprüfung fehlgeschlagen")
                    refined_result = subprocess.run([adb, "-s", serial, "shell", "am", "instrument", "-w", "-r",
                        "-e", "class", "de.solvex.radiomischwerk.feature.playerui.PlayerRefinementTest",
                        "-e", "captureScreenshots", "true", package + "/androidx.test.runner.AndroidJUnitRunner"],
                        capture_output=True, text=True, encoding="utf-8", check=True, timeout=240)
                    print(refined_result.stdout, flush=True)
                    if "OK (4 tests)" not in refined_result.stdout or "FAILURES" in refined_result.stdout:
                        raise RuntimeError("Vinyl-, Titel- und Goldleistenprüfung fehlgeschlagen")
                    for name in ["vinyl-" + x for x in ["small", "normal", "landscape", "tablet", "large-font"]] + [
                                 "track-short", "track-long", "autodj"] + ["charts-" + x for x in ["small", "normal", "landscape", "tablet", "large-font"]]:
                        filename = "android-refined-" + name + ".png"
                        subprocess.run([adb, "-s", serial, "pull", f"/sdcard/Android/data/{package}/files/screenshots/{filename}", str(staging / filename)], check=True)
                        if not (staging / filename).read_bytes().startswith(b"\x89PNG\r\n\x1a\n"):
                            raise RuntimeError("Ungültige Aufnahme: " + filename)
                    capture_dialog_matrix(adb, serial, package, staging)
                    for name in ["timer-off", "timer-15", "timer-30", "timer-60", "timer-small", "timer-normal",
                                 "timer-landscape", "timer-tablet", "timer-large-font", "schedule", "schedule-large-font"]:
                        extra = "android-polish-" + name + ".png"
                        subprocess.run([adb, "-s", serial, "pull",
                            f"/sdcard/Android/data/{package}/files/screenshots/{extra}", str(staging / extra)], check=True)
                        if not (staging / extra).read_bytes().startswith(b"\x89PNG\r\n\x1a\n"):
                            raise RuntimeError("Ungültige PNG-Aufnahme: " + extra)
                    for extra in ["android-splash.png", "android-player-live-blue.png", "android-player-live-rose.png",
                                  "android-player-stopped.png", "android-player-wishbox-locked.png",
                                  "android-navigation-tooltip.png", "android-team-cached-error.png",
                                  "android-schedule-cached.png", "android-team-profile.png"] + [
                                  "android-layout-" + name + ".png" for name in ["360-800", "412-915", "tablet", "360-640",
                                      "landscape", "large-font", "player-hint", "long-welcome", "short-copy"]]:
                        subprocess.run([adb, "-s", serial, "pull",
                            f"/sdcard/Android/data/{package}/files/screenshots/{extra}", str(staging / extra)], check=True)
                        if not (staging / extra).read_bytes().startswith(b"\x89PNG\r\n\x1a\n"):
                            raise RuntimeError("Ungültige PNG-Aufnahme: " + extra)
            # Die fünf echten App-Reiter über dieselbe isolierte Test-Application aufnehmen.
            for folder in ["debug", "androidTest/debug"]:
                apks = list((ROOT / "../../build/android-radio/app/outputs/apk" / folder).glob("*.apk"))
                if len(apks) != 1:
                    raise RuntimeError("Keine eindeutige App-APK für " + folder)
                subprocess.run([adb, "-s", serial, "install", "-r", "-t", str(apks[0])], check=True)
            for route in ["team", "wunschbox", "sendeplan", "historie", "hoerercharts", "charts-hidden", "start"]:
                # Je Aufnahme ein frischer Instrumentationsprozess mit eigenem synthetischem Zustand.
                # Auch den vorherigen MediaSession-Dienst und seine Bindungen vollständig beenden.
                subprocess.run([adb, "-s", serial, "shell", "pm", "clear", "de.solvex.radiomischwerk"], check=True)
                result = subprocess.run([adb, "-s", serial, "shell", "am", "instrument", "-w", "-r",
                    "-e", "class", "de.solvex.radiomischwerk.NavigationScreenshotTest",
                    "-e", "captureScreenshots", "true", "-e", "screenshotRoute", route,
                    "de.solvex.radiomischwerk.test/de.solvex.radiomischwerk.PlaybackTestRunner"],
                    capture_output=True, text=True, encoding="utf-8", check=True, timeout=120)
                print(result.stdout, flush=True)
                if "OK (1 test)" not in result.stdout or "FAILURES" in result.stdout:
                    crash = subprocess.run([adb, "-s", serial, "logcat", "-d"], capture_output=True, timeout=15)
                    (WORK / ("android-" + route + "-crash.log")).write_bytes(crash.stdout + crash.stderr)
                    raise RuntimeError("Aufnahme des App-Reiters fehlgeschlagen: " + route)
                name = "android-" + route + ".png"
                subprocess.run([adb, "-s", serial, "pull",
                    f"/sdcard/Android/data/de.solvex.radiomischwerk/files/screenshots/{name}", str(staging / name)], check=True)
                if not (staging / name).read_bytes().startswith(b"\x89PNG\r\n\x1a\n"):
                    raise RuntimeError("Ungültige PNG-Aufnahme: " + name)
            if args.check_content_firebase:
                verify_content_roundtrip()
            # Funktionsnachweise gehören zum wiederholbaren Aufnahmeweg, nicht nur zu einem lokalen Hilfsaufruf.
            groups = [
                ("navigation-audio", "de.solvex.radiomischwerk", PROJECT / "app/src/androidTest/java/de/solvex/radiomischwerk",
                 ["PlayerNavigationTest", "ChartsNavigationTest", "PlaybackSessionTest", "WishboxEntryTest", "SharedWishStatusTest", "SleepTimerServiceTest"],
                 "de.solvex.radiomischwerk.test/de.solvex.radiomischwerk.PlaybackTestRunner"),
                ("controls", "de.solvex.radiomischwerk.feature.playerui", PROJECT / "core-player-ui/src/androidTest/java/de/solvex/radiomischwerk/feature/playerui",
                 ["PlayerTransportTest", "TrackHistoryListTest", "PlayerHaloRenderTest", "NavigationTooltipTest", "SongRatingsUiTest", "RatingAccessibilityTest", "DisplayReviewTest", "WorkshopReflectionsTest"],
                 "de.solvex.radiomischwerk.feature.playerui.test/androidx.test.runner.AndroidJUnitRunner"),
            ]
            for label, package_name, folder, names, runner in groups:
                expected = sum(len(re.findall(r"@Test\b", (folder / (name + ".kt")).read_text(encoding="utf-8-sig"))) for name in names)
                capture_args = ["-e", "captureScreenshots", "true"] if label == "controls" else []
                result = subprocess.run([adb, "-s", serial, "shell", "am", "instrument", "-w", "-r"] + capture_args + ["-e", "class",
                    ",".join(package_name + "." + name for name in names), runner], capture_output=True, text=True, encoding="utf-8", timeout=240)
                (WORK / (label + "-tests.log")).write_text(result.stdout + result.stderr, encoding="utf-8")
                print(result.stdout, flush=True)
                if result.returncode != 0 or f"OK ({expected} tests)" not in result.stdout or "FAILURES" in result.stdout:
                    raise RuntimeError("Native Funktionsprüfung fehlgeschlagen: " + label)
                if label == "controls":
                    for case in ["compact", "large-font", "landscape", "tablet"]:
                        reflection_name = "android-reflections-" + case + ".png"
                        subprocess.run([adb, "-s", serial, "pull", f"/sdcard/Android/data/{package_name}.test/files/screenshots/{reflection_name}", str(staging / reflection_name)], check=True)
                        if not (staging / reflection_name).read_bytes().startswith(b"\x89PNG\r\n\x1a\n"):
                            raise RuntimeError("Ungültige Aufnahme der zwei Goldreflexe: " + case)
                    filename = "android-navigation-locked-feedback.png"
                    subprocess.run([adb, "-s", serial, "pull", f"/sdcard/Android/data/de.solvex.radiomischwerk.feature.playerui.test/files/screenshots/{filename}",
                        str(staging / filename)], check=True)
                    if not (staging / filename).read_bytes().startswith(b"\x89PNG\r\n\x1a\n"):
                        raise RuntimeError("Ungültige Aufnahme der Navigationsrückmeldung")
            metrics = subprocess.run([adb, "-s", serial, "logcat", "-d", "-s", "MwPlayerReview:I", "*:S"],
                capture_output=True, text=True, encoding="utf-8", check=True, timeout=15)
            (WORK / "player-review-metrics.log").write_text(metrics.stdout, encoding="utf-8")
            export_store_images(staging)
            documented = Path(tempfile.mkdtemp(prefix="documented-", dir=WORK))
            for name in DOCUMENTED:
                shutil.copy2(staging / name, documented / name)
            # Erst nach vollständigem Erfolg ersetzen; bei Fehler bleiben alle alten Bilder erhalten.
            backup = WORK / "previous"
            if not backup.resolve().is_relative_to(WORK.resolve()) or not TARGET.resolve().is_relative_to(PROJECT.resolve()):
                raise RuntimeError("Aufnahmeziele liegen außerhalb des vorgesehenen Projektbereichs.")
            if backup.exists():
                remove_path(backup)
            if TARGET.exists():
                TARGET.rename(backup)
            TARGET.parent.mkdir(parents=True, exist_ok=True)
            try:
                documented.rename(TARGET)
            except BaseException:
                if backup.exists():
                    backup.rename(TARGET)
                raise
            if backup.exists():
                remove_path(backup)
            WEAR_STORE.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(staging / "wear-player.png", WEAR_STORE)
            remove_path(staging)
            print("App- und Wear-Aufnahmen geprüft; dokumentierte Bilder erneuert: docs/screenshots/android/ und docs/screenshots/store/wear/")
        finally:
            subprocess.run([adb, "-s", serial, "emu", "kill"], capture_output=True, timeout=15)
            try:
                process.wait(timeout=20)
            except subprocess.TimeoutExpired:
                process.terminate()


if __name__ == "__main__":
    main()
