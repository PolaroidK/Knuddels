"""Entbehrliche eigene Projektdateien wiederherstellbar aufräumen."""
import os
from pathlib import Path
import shutil
import subprocess
import sys


def recycle(target):
    root = Path(__file__).resolve().parents[2]
    build = (root / '../../build/android-radio').resolve()
    target = Path(os.path.abspath(target))
    if not target.exists():
        return
    if not any(target.resolve().is_relative_to(allowed) and target.resolve() != allowed for allowed in (root, build)):
        raise RuntimeError('Papierkorbziel liegt außerhalb des eigenen Projektbereichs.')
    for part in [target, *target.parents]:
        if part in (root, build):
            break
        if part.is_symlink() or (hasattr(part, 'is_junction') and part.is_junction()):
            raise RuntimeError('Verknüpfungen sind keine zulässigen Bereinigungsziele.')
    if target.is_dir():
        for directory, folders, files in os.walk(target, followlinks=False):
            for name in folders + files:
                part = Path(directory) / name
                if part.is_symlink() or getattr(part.lstat(), 'st_file_attributes', 0) & 0x400:
                    raise RuntimeError('Eine Verknüpfung im Arbeitsordner verhindert die automatische Bereinigung.')
    if os.environ.get('GITHUB_ACTIONS') == 'true' and os.environ.get('RUNNER_ENVIRONMENT') == 'github-hosted':
        # Ausschließlich eigene temporäre Daten auf wegwerfbaren gehosteten CI-Runnern.
        if not target.resolve().is_relative_to(build):
            raise RuntimeError('Die CI-Ausnahme gilt nur für eigene build/-Zwischenstände.')
        shutil.rmtree(target) if target.is_dir() else target.unlink()
    elif os.name == 'nt':
        shell = shutil.which('pwsh') or shutil.which('powershell')
        if not shell:
            raise RuntimeError('Kein Windows-Papierkorbmechanismus verfügbar; Datei bleibt erhalten.')
        script = """Add-Type -AssemblyName Microsoft.VisualBasic
$ErrorActionPreference = 'Stop'
if (Test-Path -LiteralPath $env:RADIO_RECYCLE_PATH -PathType Container) {
 $prefix = $env:RADIO_RECYCLE_PATH.TrimEnd('\\') + '\\'
 $active = Get-CimInstance Win32_Process | Where-Object {
   $_.ExecutablePath -and $_.ExecutablePath.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase)
 }
 if ($active) { throw 'Ein laufender Prozess verwendet diesen Arbeitsordner; er bleibt erhalten.' }
 [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($env:RADIO_RECYCLE_PATH, 'OnlyErrorDialogs', 'SendToRecycleBin')
} else {
 [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($env:RADIO_RECYCLE_PATH, 'OnlyErrorDialogs', 'SendToRecycleBin')
}"""
        subprocess.run([shell, '-NoProfile', '-Command', script], check=True,
                       env=dict(os.environ, RADIO_RECYCLE_PATH=str(target.resolve())))
    else:
        raise RuntimeError('Für diesen lokalen Host fehlt ein geprüfter Papierkorbweg; Datei bleibt erhalten.')


if __name__ == '__main__':
    for argument in sys.argv[1:]:
        recycle(argument)
