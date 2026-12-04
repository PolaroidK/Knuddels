"""Geprüften kontenfreien Windows-Installer (MSI) bauen."""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import tempfile
import argparse
import uuid
import hashlib
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any
from contextlib import contextmanager
from remove_path import remove_path

# Bereichswurzel project/mychannel-deploy; temporäre Ausgaben liegen im Repository-Stamm unter build/mychannel-deploy/.
AREA_ROOT = Path(__file__).resolve().parents[1]
REPOSITORY_ROOT = AREA_ROOT.parents[1]
SOURCE_ROOT = AREA_ROOT / "src"
# Build-Eingaben der Bereichswurzel; Überblick, Änderungsverlauf und Technikdateien gehören nicht dazu.
SOURCE_ENTRIES = ("Directory.Build.props", "contracts", "docs", "installer", "src", "tests", "tools")
BUILD_ROOT = REPOSITORY_ROOT / "build" / "mychannel-deploy"
INSTALLER_PROJECT = AREA_ROOT / "installer" / "MyChannelDeploy.Installer.wixproj"
MANIFEST = "release-manifest.json"
# Eigene Ausgaben im Zielordner: Nachweis, MSI jeder Version und das Setup bis Version 1.1.
OWN_OUTPUT = re.compile(r"release-manifest\.json|MyChannel-Deploy-[0-9]+\.[0-9]+\.msi|MyChannel Deploy Setup\.exe")


def build_properties() -> ET.Element:
    return ET.parse(SOURCE_ROOT.parent / "Directory.Build.props").getroot()


def project_version() -> str:
    version = build_properties().findtext("./PropertyGroup/Version", "")
    if not re.fullmatch(r"[0-9]+\.[0-9]+", version):
        raise ValueError("Die Produktversion muss dem Schema X.X entsprechen.")
    return version


def release_asset() -> str:
    """Dateiname der Auslieferung aus <ReleaseAsset> in Directory.Build.props."""
    asset = build_properties().findtext("./PropertyGroup/ReleaseAsset", "").replace("$(Version)", project_version())
    if not re.fullmatch(r"MyChannel-Deploy-[0-9]+\.[0-9]+\.msi", asset):
        raise ValueError("<ReleaseAsset> muss MyChannel-Deploy-$(Version).msi lauten.")
    return asset


def installer_version(path: Path) -> str:
    """ProductVersion der MSI über die Windows-Installer-Schnittstelle lesen."""
    environment = dict(os.environ, MYCHANNEL_INSTALLER=str(path))
    script = (
        "$installer = New-Object -ComObject WindowsInstaller.Installer; "
        "$database = $installer.GetType().InvokeMember('OpenDatabase', 'InvokeMethod', $null, $installer, @($env:MYCHANNEL_INSTALLER, 0)); "
        "$view = $database.GetType().InvokeMember('OpenView', 'InvokeMethod', $null, $database, @(\"SELECT Value FROM Property WHERE Property='ProductVersion'\")); "
        "[void]$view.GetType().InvokeMember('Execute', 'InvokeMethod', $null, $view, $null); "
        "$record = $view.GetType().InvokeMember('Fetch', 'InvokeMethod', $null, $view, $null); "
        "$record.GetType().InvokeMember('StringData', 'GetProperty', $null, $record, @(1))"
    )
    return subprocess.check_output(
        ["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", script], env=environment, text=True
    ).strip()


def source_fingerprints() -> dict[str, str]:
    """Build-Eingaben erfassen; erzeugte Ordner und Zugangsdaten bleiben außen vor."""
    result = {}
    entries = [AREA_ROOT / name for name in SOURCE_ENTRIES]
    for path in sorted(path for entry in entries for path in ([entry] if entry.is_file() else entry.rglob("*"))):
        relative = path.relative_to(AREA_ROOT)
        if not path.is_file() or any(part.lower() in {"bin", "obj", "__pycache__"} for part in relative.parts):
            continue
        data = path.read_bytes()
        if path.suffix.lower() in {".cs", ".csproj", ".props", ".xaml", ".py", ".md", ".wxs", ".wixproj", ".json", ".manifest", ".svg"}:
            data = data.replace(b"\r\n", b"\n")
        result[relative.as_posix()] = hashlib.sha256(data).hexdigest()
    return result


def verify_release(output: Path) -> dict[str, Any]:
    manifest = json.loads((output / MANIFEST).read_text(encoding="utf-8"))
    if manifest.get("embeddedProfiles") is not False:
        raise ValueError("Installer mit eingebetteten Zugangsdaten sind nicht zulässig.")
    if manifest["sourceFiles"] != source_fingerprints():
        raise ValueError("Build-Eingaben und Auslieferungsnachweis stimmen nicht überein.")
    if manifest.get("asset") != release_asset():
        raise ValueError("Der Nachweis gehört nicht zur Auslieferung aus <ReleaseAsset>.")
    installer = output / manifest["asset"]
    if manifest["version"] != project_version() or installer_version(installer) != project_version():
        raise ValueError("Programm-, Installer- und Manifestversion stimmen nicht überein.")
    if manifest["sha256"] != hashlib.sha256(installer.read_bytes()).hexdigest():
        raise ValueError("Die Installer-Prüfsumme stimmt nicht überein.")
    return manifest


def build_installer(output: Path) -> Path:
    """Das WiX-Projekt veröffentlicht die kontenfreie Anwendung und verpackt sie als MSI."""
    subprocess.run(
        ["dotnet", "build", str(INSTALLER_PROJECT), "--configuration", "Release", "--no-incremental",
         f"-p:Version={project_version()}", "--output", str(output), "--nologo"],
        check=True, cwd=AREA_ROOT,
    )
    installer = output / release_asset()
    if not installer.is_file():
        raise RuntimeError(f"Installer wurde nicht erzeugt: {installer}")
    return installer


def publish_release(candidate: Path, manifest: dict, output: Path) -> None:
    """Ein vollständiges geprüftes Paar austauschen; bei Fehlern den Altstand erhalten."""
    for parent in (output, *output.parents):
        if parent.is_symlink() or parent.is_junction():
            raise ValueError("Auslieferungsziele dürfen keine Verknüpfungen sein.")
    if output.exists() and any(not OWN_OUTPUT.fullmatch(p.name) for p in output.iterdir()):
        raise ValueError("Der Ausgabeordner enthält fremde Dateien; unverändert gelassen.")
    output.parent.mkdir(parents=True, exist_ok=True)
    stage = output.parent / ("." + output.name + ".stage-" + uuid.uuid4().hex)
    previous = output.parent / ("." + output.name + ".previous-" + uuid.uuid4().hex)
    stage.mkdir()
    try:
        shutil.copy2(candidate, stage / candidate.name)
        (stage / MANIFEST).write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        verify_release(stage)
        existed = output.exists()
        if existed: output.rename(previous)
        try:
            stage.rename(output)
        except BaseException:
            if existed: previous.rename(output)
            raise
        if existed: remove_path(previous, output.parent)
    finally:
        if stage.exists(): remove_path(stage, output.parent)


@contextmanager
def package_directory():
    work = Path(tempfile.mkdtemp(prefix="package-", dir=BUILD_ROOT))
    try:
        yield work
    finally:
        remove_path(work, BUILD_ROOT)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--output-dir", type=Path, help="Zielordner für die MSI (Standard: build/mychannel-deploy/dist im Repository-Stamm)")
    parser.add_argument("--verify-release", action="store_true", help="Vorhandene MSI und deren Quellnachweis prüfen, ohne einen Build zu starten")
    arguments = parser.parse_args()
    output = (arguments.output_dir or BUILD_ROOT / "dist").resolve()
    if arguments.verify_release:
        verify_release(output)
        print("Installer, Version und Build-Eingaben stimmen überein.")
        return
    BUILD_ROOT.mkdir(parents=True, exist_ok=True)
    if not BUILD_ROOT.resolve().is_relative_to(REPOSITORY_ROOT.resolve()):
        raise ValueError("Der temporäre Buildordner muss im eigenen Repository liegen.")
    # xUnit-Stufen 1 bis 3 beider Testprojekte vor dem Bau; die Stufen einzeln führt project/tools/dotnet-tests/Test-Stufen.ps1 aus.
    for project in ("MyChannelDeploy.Tests", "MyChannelDeploy.UiTests"):
        subprocess.run(["dotnet", "test", str(AREA_ROOT / "tests" / project / f"{project}.csproj"), "--configuration", "Release",
                        "--filter", "Category!=Abnahme"], check=True, cwd=AREA_ROOT)
    version = project_version()
    inputs = source_fingerprints()
    with package_directory() as directory:
        candidate = build_installer(Path(directory) / "installer")
        if installer_version(candidate) != version or source_fingerprints() != inputs:
            raise ValueError("Installer-Version oder Build-Eingaben haben sich während des Builds verändert.")
        manifest = {"formatVersion": 2, "version": version, "asset": candidate.name, "embeddedProfiles": False,
                    "sha256": hashlib.sha256(candidate.read_bytes()).hexdigest(), "sourceFiles": inputs}
        publish_release(candidate, manifest, output)
    verify_release(output)
    print(f"Fertig: {output / release_asset()} (Version {version})")


if __name__ == "__main__":
    main()
