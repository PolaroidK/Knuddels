"""Eigene Arbeitsdateien direkt löschen; ein Papierkorb ist nicht erforderlich."""
from pathlib import Path
import shutil


def remove_path(path: Path, root: Path) -> None:
    """Löscht path direkt, wenn es aufgelöst unterhalb von root liegt und keine Verknüpfung berührt."""
    path, root = Path(path).absolute(), Path(root).resolve()
    if not path.exists():
        return
    if path == root or not path.resolve().is_relative_to(root):
        raise ValueError("Bereinigungsziel liegt außerhalb des bestätigten Arbeitsbereichs.")
    for item in (path, *path.parents):
        if item.is_symlink() or (hasattr(item, "is_junction") and item.is_junction()):
            raise ValueError("Verknüpfungen sind keine Bereinigungsziele.")
        if item == root:
            break
    if path.is_dir():
        shutil.rmtree(path)
    else:
        path.unlink()
