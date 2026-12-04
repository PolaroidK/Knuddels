"""MSI-Lebenszyklus ausschließlich auf einem wegwerfbaren GitHub-Runner prüfen.

Installation einer älteren Version, Update und Uninstall-Einträge prüft die Installer-Abnahme des Bausteins
windows-release (Test-WindowsInstaller.ps1, Stufe 4); hier geht es um die installierte Anwendung selbst: WPF-Laufzeit,
Hintergrundstart, Autostart, Entfernen des alten Autostart-Werts und Deinstallation mit erhaltenem Benutzerbestand.
Geprüft wird die MSI, die die Installer-Abnahme im selben Lauf unter build/mychannel-deploy/installer-abnahme/<Version>/
gebaut und installiert hat; der Release-Weg veröffentlicht genau diese Datei.
"""
from pathlib import Path
import argparse
import hashlib
import os
import subprocess
import sys
import time
import winreg
import xml.etree.ElementTree as ET

AREA_ROOT = Path(__file__).resolve().parents[1]
BUILD_ROOT = AREA_ROOT.parents[1] / "build" / "mychannel-deploy"
INSTALLER_ROOT = BUILD_ROOT / "installer-abnahme"
APP_ID = "de.solvex.mychanneldeploy"
LEGACY_RUN_VALUE = "MyChannel Deploy"
RUN_KEY = r"Software\Microsoft\Windows\CurrentVersion\Run"
sys.path.insert(0, str(AREA_ROOT / "tools"))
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


def msiexec(arguments, log, timeout=180):
    """msiexec still ausführen; 3010 (Neustart empfohlen) gilt als Erfolg."""
    command = ["msiexec.exe", *arguments, "/qn", "/norestart", "/l*v", str(log)]
    try:
        run_gui(command, timeout)
    except subprocess.CalledProcessError as error:
        if error.returncode != 3010:
            raise RuntimeError(f"msiexec {arguments[0]} ist fehlgeschlagen ({error.returncode}), Protokoll {log}.") from error


def run_value_exists(name):
    try:
        key = winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY)
    except FileNotFoundError:
        return False  # Auch ein vollständig entfernter leerer Run-Schlüssel ist korrekt.
    with key:
        try:
            winreg.QueryValueEx(key, name)
        except FileNotFoundError:
            return False
    return True


def default_installer():
    """<ReleaseAsset> der aktuellen <Version> aus Directory.Build.props in der Ausgabe der Installer-Abnahme."""
    group = ET.parse(AREA_ROOT / "Directory.Build.props").getroot()
    version = group.findtext("./PropertyGroup/Version", "")
    asset = group.findtext("./PropertyGroup/ReleaseAsset", "").replace("$(Version)", version)
    return INSTALLER_ROOT / version / asset


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--installer", type=Path, help="MSI aus build/mychannel-deploy/installer-abnahme (Standard: <ReleaseAsset> der aktuellen Version)")
    args = parser.parse_args()
    if os.environ.get("GITHUB_ACTIONS") != "true" or os.environ.get("RUNNER_ENVIRONMENT") != "github-hosted":
        parser.error("Diese Installation ist ausschließlich auf einem isolierten GitHub-gehosteten Runner zulässig.")
    installer = (args.installer or default_installer()).resolve(strict=True)
    if not installer.is_relative_to(INSTALLER_ROOT.resolve()) or installer.suffix.lower() != ".msi":
        parser.error("Nur die eigene MSI der Installer-Abnahme unter build/mychannel-deploy/installer-abnahme ist als Testeingabe zulässig.")
    work = BUILD_ROOT / "installer-probe"
    if work.exists():
        raise RuntimeError("Ein vorhandener Prüfbestand wird nicht überschrieben.")
    installed = Path(os.environ.get("ProgramW6432") or os.environ["ProgramFiles"]) / "Solvex/MyChannel Deploy/MyChannel Deploy.exe"
    if installed.exists():
        raise RuntimeError("MyChannel Deploy ist auf dem Runner bereits installiert.")
    work.mkdir(parents=True)
    local = Path(os.environ["LOCALAPPDATA"]) / APP_ID
    legacy = Path(os.environ["LOCALAPPDATA"]) / "MyChannel Deploy"
    if (local.exists() and list(local.iterdir())) or legacy.exists():
        raise RuntimeError("Vorhandene Produktdaten werden durch diesen Test nicht angefasst.")
    local.mkdir(exist_ok=True)
    # Synthetischer Autostart-Wert bis Version 1.1; der Installer muss ihn entfernen.
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, RUN_KEY) as key:
        winreg.SetValueEx(key, LEGACY_RUN_VALUE, 0, winreg.REG_SZ, "synthetischer alter Autostart")
    sentinel = local / "installer-probe-preserve.bin"
    sentinel.write_bytes(b"synthetischer erhaltenswerter Benutzerbestand")
    expected = hashlib.sha256(sentinel.read_bytes()).digest()
    process = None
    is_installed = False
    try:
        print("MSI installieren", flush=True)
        msiexec(["/i", str(installer)], work / "installation.log")
        is_installed = True
        if not installed.is_file():
            raise RuntimeError("Der Installer hat das Programm nicht nach Programme\\Solvex\\MyChannel Deploy installiert.")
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
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY) as key:
            value, _ = winreg.QueryValueEx(key, APP_ID)
            if str(installed).lower() not in value.lower() or "--background" not in value:
                raise RuntimeError("Der bestätigte Autostart verweist nicht auf die installierte Anwendung.")
        if run_value_exists(LEGACY_RUN_VALUE):
            raise RuntimeError("Der Installer hat den bisherigen Autostart-Wert nicht entfernt.")
        if legacy.exists():
            raise RuntimeError("Der neue Start hat einen Datenordner unter der bisherigen Kennung angelegt.")
        print("Deinstallation und Datenerhalt prüfen", flush=True)
        msiexec(["/x", str(installer)], work / "deinstallation.log")
        is_installed = False
        if installed.exists():
            raise RuntimeError("Deinstallation hat die eigene Programmdatei zurückgelassen.")
        if run_value_exists(APP_ID) or run_value_exists(LEGACY_RUN_VALUE):
            raise RuntimeError("Deinstallation hat den eigenen Autostart zurückgelassen.")
        if hashlib.sha256(sentinel.read_bytes()).digest() != expected:
            raise RuntimeError("Installation oder Deinstallation hat Benutzerbestand verändert.")
        print("PASS: Isolierte MSI-Installation, installierte WPF-Laufzeit, Hintergrundstart, Autostart und Deinstallation mit Datenerhalt")
    finally:
        if process is not None and process.poll() is None:
            process.kill(); process.wait(timeout=20)
        if is_installed:
            subprocess.run(["msiexec.exe", "/x", str(installer), "/qn", "/norestart"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if run_value_exists(LEGACY_RUN_VALUE):
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY, 0, winreg.KEY_SET_VALUE) as key:
                winreg.DeleteValue(key, LEGACY_RUN_VALUE)
        if sentinel.exists():
            remove_path(sentinel, local)
        remove_path(work, BUILD_ROOT)


if __name__ == "__main__":
    main()
