"""Geprüften kontenfreien Windows-Installer bauen."""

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
AREA_ROOT = Path(__file__).resolve().parents[2]
REPOSITORY_ROOT = AREA_ROOT.parents[1]
SOURCE_ROOT = AREA_ROOT / "project" / "src"
ICON_FILE = SOURCE_ROOT / "assets" / "mychannel_deploy.ico"
WIZARD_IMAGE_FILE = SOURCE_ROOT / "assets" / "mychannel_deploy_wizard.bmp"
BUILD_ROOT = REPOSITORY_ROOT / "build" / "mychannel-deploy"
INSTALLER_SCRIPT = SOURCE_ROOT.parent / "tools" / "mychannel_deploy.iss"
CSPROJ = SOURCE_ROOT / "MyChannelDeploy.csproj"


def installer_compiler() -> Path:
    """Locate Inno Setup's compiler installed for either the current user or all users."""
    candidates = [
        Path(os.environ.get("LOCALAPPDATA", "")) / "Programs" / "Inno Setup 6" / "ISCC.exe",
        Path(os.environ.get("ProgramFiles", "")) / "Inno Setup 6" / "ISCC.exe",
        Path(os.environ.get("ProgramFiles(x86)", "")) / "Inno Setup 6" / "ISCC.exe",
    ]
    if compiler := shutil.which("ISCC.exe"):
        candidates.insert(0, Path(compiler))
    for candidate in candidates:
        if candidate.is_file():
            return candidate
    raise RuntimeError("Inno Setup 6 wurde nicht gefunden. Bitte zuerst Inno Setup installieren.")


def project_version() -> str:
    version = ET.parse(SOURCE_ROOT.parent / "Directory.Build.props").findtext("./PropertyGroup/Version", "")
    if not re.fullmatch(r"[0-9]+\.[0-9]+", version):
        raise ValueError("Die Produktversion muss dem Schema X.X entsprechen.")
    return version


def file_version(path: Path) -> str:
    environment = dict(os.environ, MYCHANNEL_VERSION_FILE=str(path))
    return subprocess.check_output([
        "powershell.exe", "-NoProfile", "-NonInteractive", "-Command",
        "(Get-Item -LiteralPath $env:MYCHANNEL_VERSION_FILE).VersionInfo.ProductVersion.Trim()",
    ], env=environment, text=True).strip()


def source_fingerprints() -> dict[str, str]:
    """Build-Eingaben erfassen; erzeugte Ordner und Zugangsdaten bleiben außen vor."""
    result = {}
    for path in sorted((AREA_ROOT / "project").rglob("*")):
        relative = path.relative_to(AREA_ROOT)
        if not path.is_file() or any(part.lower() in {"bin", "obj", "__pycache__"} for part in relative.parts):
            continue
        data = path.read_bytes()
        if path.suffix.lower() in {".cs", ".csproj", ".props", ".xaml", ".py", ".md", ".iss", ".json", ".manifest", ".svg"}:
            data = data.replace(b"\r\n", b"\n")
        result[relative.as_posix()] = hashlib.sha256(data).hexdigest()
    return result


def verify_release(output: Path) -> dict[str, Any]:
    manifest = json.loads((output / "release-manifest.json").read_text(encoding="utf-8"))
    installer = output / "MyChannel Deploy Setup.exe"
    if manifest.get("embeddedProfiles") is not False:
        raise ValueError("Installer mit eingebetteten Zugangsdaten sind nicht zulässig.")
    if manifest["sourceFiles"] != source_fingerprints():
        raise ValueError("Build-Eingaben und Auslieferungsnachweis stimmen nicht überein.")
    if manifest["version"] != project_version() or file_version(installer) != project_version():
        raise ValueError("Programm-, Setup- und Manifestversion stimmen nicht überein.")
    if manifest["sha256"] != hashlib.sha256(installer.read_bytes()).hexdigest():
        raise ValueError("Die Installer-Prüfsumme stimmt nicht überein.")
    return manifest


def build_installer(executable: Path, output: Path) -> Path:
    """Kontenfreies Programm als Windows-Installer verpacken."""
    setup = output / "MyChannel Deploy Setup.exe"
    subprocess.run(
        [
            str(installer_compiler()),
            f"/DMyAppSource={executable}",
            f"/DMyAppOutput={output}",
            f"/DMyAppIcon={ICON_FILE}",
            f"/DMyAppWizardImage={WIZARD_IMAGE_FILE}",
            f"/DMyAppVersion={project_version()}",
            str(INSTALLER_SCRIPT),
        ],
        check=True,
    )
    if not setup.is_file():
        raise RuntimeError(f"Installer wurde nicht erzeugt: {setup}")
    return setup


def publish_release(candidate: Path, manifest: dict, output: Path) -> None:
    """Ein vollständiges geprüftes Paar austauschen; bei Fehlern den Altstand erhalten."""
    for parent in (output, *output.parents):
        if parent.is_symlink() or parent.is_junction():
            raise ValueError("Auslieferungsziele dürfen keine Verknüpfungen sein.")
    if output.exists() and any(p.name not in {"MyChannel Deploy Setup.exe", "release-manifest.json"} for p in output.iterdir()):
        raise ValueError("Der Ausgabeordner enthält fremde Dateien; unverändert gelassen.")
    output.parent.mkdir(parents=True, exist_ok=True)
    stage = output.parent / ("." + output.name + ".stage-" + uuid.uuid4().hex)
    previous = output.parent / ("." + output.name + ".previous-" + uuid.uuid4().hex)
    stage.mkdir()
    try:
        shutil.copy2(candidate, stage / candidate.name)
        (stage / "release-manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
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
    parser.add_argument("--output-dir", type=Path, help="Zielordner für den Setup-Installer (Standard: build/mychannel-deploy/dist im Repository-Stamm)")
    parser.add_argument("--verify-release", action="store_true", help="Vorhandenes Setup und dessen Quellnachweis prüfen, ohne einen Build zu starten")
    arguments = parser.parse_args()
    output = (arguments.output_dir or BUILD_ROOT / "dist").resolve()
    if arguments.verify_release:
        verify_release(output)
        print("Installer, Version und Build-Eingaben stimmen überein.")
        return
    BUILD_ROOT.mkdir(parents=True, exist_ok=True)
    if not BUILD_ROOT.resolve().is_relative_to(REPOSITORY_ROOT.resolve()):
        raise ValueError("Der temporäre Buildordner muss im eigenen Repository liegen.")
    subprocess.run(["dotnet", "run", "--project", str(SOURCE_ROOT.parent / "tests" / "MyChannelDeploy.Core.Tests.csproj"), "--configuration", "Release"], check=True)
    version = project_version()
    inputs = source_fingerprints()
    with package_directory() as directory:
        work = Path(directory)
        payload_output = work / "payload"
        stage = work / "installer"
        stage.mkdir()
        command = [
            "dotnet", "publish", str(CSPROJ), "--configuration", "Release", "--runtime", "win-x64",
            "--self-contained", "true", "--output", str(payload_output),
            "-p:PublishSingleFile=true", "-p:IncludeNativeLibrariesForSelfExtract=true",
            "-p:IncludeAllContentForSelfExtract=true",
            f"-p:MyChannelBuildRoot={work / 'compile'}{os.sep}",
        ]
        subprocess.run(command, check=True)
        executable = payload_output / "MyChannel Deploy.exe"
        if file_version(executable) != version:
            raise ValueError("Die Programmversion entspricht nicht der Produktversion.")
        candidate = build_installer(executable, stage)
        if file_version(candidate) != version or source_fingerprints() != inputs:
            raise ValueError("Setup-Version oder Build-Eingaben haben sich während des Builds verändert.")
        manifest = {"formatVersion": 1, "version": version, "embeddedProfiles": False,
                    "sha256": hashlib.sha256(candidate.read_bytes()).hexdigest(), "sourceFiles": inputs}
        publish_release(candidate, manifest, output)
    verify_release(output)
    print(f"Fertig: {output / 'MyChannel Deploy Setup.exe'} (Version {version})")


if __name__ == "__main__":
    main()
