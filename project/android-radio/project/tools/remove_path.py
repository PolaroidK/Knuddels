"""Entbehrliche eigene Projektdateien direkt löschen (ohne Papierkorb)."""
import os
from pathlib import Path
import shutil
import stat
import sys


def _make_writable(function, path, *_):
    # Schreibgeschützte eigene Arbeitsdateien unter Windows trotzdem löschen.
    os.chmod(path, stat.S_IWRITE)
    function(path)


def remove_path(target):
    root = Path(__file__).resolve().parents[2]
    build = (root / '../../build/android-radio').resolve()
    target = Path(os.path.abspath(target))
    if not target.exists() and not target.is_symlink():
        return
    if not any(target.resolve().is_relative_to(allowed) and target.resolve() != allowed for allowed in (root, build)):
        raise RuntimeError('Löschziel liegt außerhalb des eigenen Projektbereichs.')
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
        if sys.version_info >= (3, 12):
            shutil.rmtree(target, onexc=_make_writable)
        else:
            shutil.rmtree(target, onerror=_make_writable)
    else:
        target.unlink()


if __name__ == '__main__':
    for argument in sys.argv[1:]:
        remove_path(argument)
