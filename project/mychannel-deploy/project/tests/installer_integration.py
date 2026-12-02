"""Setup-Lebenszyklus ausschließlich auf einem wegwerfbaren GitHub-Runner prüfen."""
from pathlib import Path
import argparse
import hashlib
import os
import subprocess
import sys
import time
import winreg

AREA_ROOT = Path(__file__).resolve().parents[2]
BUILD_ROOT = AREA_ROOT.parents[1] / "build" / "mychannel-deploy"
sys.path.insert(0, str(AREA_ROOT / "project/tools"))
from remove_path import remove_path


def run_gui(command, timeout):
    # GUI-Helfer dürfen keine offenen Log-Pipes des Actions-Runners erben.
    with subprocess.Popen(command, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL) as process:
        try:
            result = process.wait(timeout=timeout)
        except subprocess.TimeoutExpired:
            subprocess.run(["taskkill", "/PID", str(process.pid), "/T", "/F"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            process.wait(timeout=20)
            raise
        if result:
            raise subprocess.CalledProcessError(result, command)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--installer", type=Path, default=BUILD_ROOT / "dist/MyChannel Deploy Setup.exe")
    args = parser.parse_args()
    if os.environ.get("GITHUB_ACTIONS") != "true" or os.environ.get("RUNNER_ENVIRONMENT") != "github-hosted":
        parser.error("Diese Installation ist ausschließlich auf einem isolierten GitHub-gehosteten Runner zulässig.")
    installer = args.installer.resolve(strict=True)
    if not installer.is_relative_to(BUILD_ROOT / "dist"):
        parser.error("Nur das eigene geprüfte Setup aus build/mychannel-deploy/dist ist als Testeingabe zulässig.")
    work = BUILD_ROOT / "installer-probe"
    if work.exists():
        raise RuntimeError("Ein vorhandener Prüfbestand wird nicht überschrieben.")
    work.mkdir(parents=True)
    installed = work / "installed/MyChannel Deploy.exe"
    local = Path(os.environ["LOCALAPPDATA"]) / "MyChannel Deploy"
    if local.exists() and list(local.iterdir()):
        raise RuntimeError("Vorhandene Produktdaten werden durch diesen Test nicht angefasst.")
    local.mkdir(exist_ok=True)
    sentinel = local / "installer-probe-preserve.bin"
    sentinel.write_bytes(b"synthetischer erhaltenswerter Benutzerbestand")
    expected = hashlib.sha256(sentinel.read_bytes()).digest()
    process = None
    try:
        command = [str(installer), "/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART", "/SP-", f"/DIR={installed.parent}"]
        print("Setup installieren bzw. aktualisieren", flush=True)
        run_gui(command, timeout=120)
        if not installed.is_file():
            raise RuntimeError("Setup hat das Programm nicht installiert.")
        print("Installierte WPF-Laufzeit prüfen", flush=True)
        run_gui([str(installed), "--capture-preview", str(work / "installed-preview.png")], timeout=30)
        if not (work / "installed-preview.png").read_bytes().startswith(b"\x89PNG\r\n\x1a\n"):
            raise RuntimeError("Die installierte Laufzeit kann die WPF-Oberfläche nicht rendern.")
        print("Hintergrundstart prüfen", flush=True)
        process = subprocess.Popen([str(installed), "--background"], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        time.sleep(2)
        if process.poll() is not None:
            raise RuntimeError("Die installierte App beendet sich unerwartet beim Hintergrundstart.")
        process.kill(); process.wait(timeout=20); process = None
        # Dasselbe Setup prüft den vorhandenen Aktualisierungs-/Reparaturweg.
        print("Setup installieren bzw. aktualisieren", flush=True)
        run_gui(command, timeout=120)
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\Run") as key:
            value, _ = winreg.QueryValueEx(key, "MyChannel Deploy")
            if str(installed).lower() not in value.lower() or "--background" not in value:
                raise RuntimeError("Der bestätigte Autostart verweist nicht auf die installierte Anwendung.")
        uninstaller = installed.parent / "unins000.exe"
        print("Deinstallation und Datenerhalt prüfen", flush=True)
        run_gui([str(uninstaller), "/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART"], timeout=120)
        if installed.exists():
            raise RuntimeError("Deinstallation hat die eigene Programmdatei zurückgelassen.")
        try:
            key = winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\Run")
        except FileNotFoundError:
            pass  # Auch ein vollständig entfernter leerer Run-Schlüssel ist korrekt.
        else:
            with key:
                try:
                    winreg.QueryValueEx(key, "MyChannel Deploy")
                except FileNotFoundError:
                    pass
                else:
                    raise RuntimeError("Deinstallation hat den eigenen Autostart zurückgelassen.")
        if hashlib.sha256(sentinel.read_bytes()).digest() != expected:
            raise RuntimeError("Installation, Update oder Deinstallation hat Benutzerbestand verändert.")
        print("PASS: Isolierte Setup-Installation, installierte WPF-Laufzeit, Hintergrundstart, Update und Deinstallation mit Datenerhalt")
    finally:
        if process is not None and process.poll() is None:
            process.kill(); process.wait(timeout=20)
        if sentinel.exists():
            remove_path(sentinel, local)
        remove_path(work, BUILD_ROOT)


if __name__ == "__main__":
    main()
