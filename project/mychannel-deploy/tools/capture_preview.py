"""Die echte WPF-Oberfläche mit synthetischen Daten außerhalb des Desktops aufnehmen."""
from pathlib import Path
import argparse
import shutil
import struct
import subprocess
from remove_path import remove_path

AREA_ROOT = Path(__file__).resolve().parents[1]
BUILD_ROOT = AREA_ROOT.parents[1] / "build" / "mychannel-deploy"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--update", action="store_true", help="Nach erfolgreicher Aufnahme das Dokumentationsbild ersetzen")
    args = parser.parse_args()
    output = BUILD_ROOT / "previews/dashboard-beispiel.png"
    output.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["dotnet", "build", str(AREA_ROOT / "src/MyChannelDeploy/MyChannelDeploy.csproj"), "-c", "Release", "--nologo"], check=True, cwd=AREA_ROOT)
    executable = BUILD_ROOT / "bin/MyChannelDeploy/Release/net10.0-windows/MyChannel Deploy.exe"
    if output.exists(): remove_path(output, BUILD_ROOT)
    subprocess.run([str(executable), "--capture-preview", str(output)], check=True, timeout=60)
    header = output.read_bytes()[:24]
    if header[:8] != b"\x89PNG\r\n\x1a\n" or struct.unpack(">II", header[16:24]) != (1040, 760):
        raise ValueError("Die neue Aufnahme ist ungültig. Das bisherige Bild bleibt erhalten.")
    if args.update:
        target = AREA_ROOT / "docs/screenshots/dashboard-beispiel.png"
        target.parent.mkdir(parents=True, exist_ok=True)
        candidate = target.with_suffix(".png.tmp")
        try:
            shutil.copy2(output, candidate)
            if candidate.read_bytes() != output.read_bytes(): raise ValueError("Die Aufnahme wurde nicht vollständig kopiert.")
            if target.exists(): remove_path(target, AREA_ROOT)
            candidate.rename(target)
        finally:
            if candidate.exists(): remove_path(candidate, AREA_ROOT)
    print("WPF-Vorschau erzeugt:", output)


if __name__ == "__main__":
    main()
