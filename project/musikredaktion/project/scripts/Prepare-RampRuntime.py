"""Reproduzierbare private CPU-Runtime aus fest gehashten öffentlichen Archiven.

Nur Build-Werkzeug; wird nicht von der Anwendung gestartet. Kein pip auf dem Ziel-PC.
"""
import argparse
import concurrent.futures
import contextlib
import ctypes
import hashlib
import json
import shutil
import tarfile
import urllib.request
import zipfile
import uuid
from pathlib import Path


def digest(path):
    with path.open('rb') as source:
        return hashlib.file_digest(source, 'sha256').hexdigest()


@contextlib.contextmanager
def exclusive_lease(path):
    from ctypes import wintypes
    kernel = ctypes.WinDLL('kernel32', use_last_error=True)
    kernel.CreateFileW.argtypes = [wintypes.LPCWSTR, wintypes.DWORD, wintypes.DWORD,
                                  wintypes.LPVOID, wintypes.DWORD, wintypes.DWORD, wintypes.HANDLE]
    kernel.CreateFileW.restype = wintypes.HANDLE
    kernel.CloseHandle.argtypes = [wintypes.HANDLE]
    handle = kernel.CreateFileW(str(path), 0x80000000, 0, None, 4, 0x80, None)
    if handle == ctypes.c_void_p(-1).value:
        raise OSError('Die Ramp-Runtime wird noch verwendet oder bereits vorbereitet. Bitte nach dem Analyseende erneut bauen.')
    try:
        yield
    finally:
        kernel.CloseHandle(handle)


def recycle(path, build):
    """Nur eigene abgeschlossene Staging-/Altordner im geprüften build/ verwerfen."""
    if not path.exists():
        return
    if path.is_symlink() or path.resolve().parent != build.resolve() or not path.name.startswith(('ramp-runtime-stage-', 'ramp-runtime-previous-')):
        raise ValueError('Ungültiges Papierkorbziel.')
    from ctypes import wintypes
    class Operation(ctypes.Structure):
        _fields_ = [('hwnd', wintypes.HWND), ('function', wintypes.UINT), ('source', wintypes.LPCWSTR),
                    ('target', wintypes.LPCWSTR), ('flags', wintypes.WORD), ('aborted', wintypes.BOOL),
                    ('mappings', wintypes.LPVOID), ('title', wintypes.LPCWSTR)]
    shell = ctypes.WinDLL('shell32', use_last_error=True)
    shell.SHFileOperationW.argtypes = [ctypes.POINTER(Operation)]
    operation = Operation(None, 3, str(path.resolve()) + '\0\0', None, 0x454, False, None, None)
    if shell.SHFileOperationW(ctypes.byref(operation)) or operation.aborted:
        raise OSError('Der überholte Ramp-Zwischenstand konnte nicht in den Windows-Papierkorb verschoben werden.')


def valid_cache(output, inputs):
    try:
        record = json.loads((output / 'runtime-files.json').read_text(encoding='utf-8'))
        if record.get('schema') != 2 or record.get('inputSha256') != inputs:
            return False
        files = record['files']
        names = [item['path'] for item in files]
        actual = {p.relative_to(output).as_posix() for p in output.rglob('*') if p.is_file() and p.name != 'runtime-files.json'}
        if len(names) != len(set(names)) or set(names) != actual:
            return False
        for item in files:
            path = output / item['path']
            if path.is_symlink() or not path.resolve().is_relative_to(output.resolve()) or path.stat().st_size != item['size'] or digest(path) != item['sha256']:
                return False
        return True
    except (OSError, ValueError, KeyError, TypeError):
        return False


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', required=True)
    args = parser.parse_args()
    root = Path(args.root).resolve()
    manifest_path = root / 'project/MusikSchnitt/Ramp/runtime-manifest.json'
    manifest = json.loads(manifest_path.read_text(encoding='utf-8-sig'))
    if any(asset['kind'] == 'model' and asset.get('redistributionApproved') is not True for asset in manifest):
        raise ValueError('Die Auslieferungsfreigabe der Modellgewichte fehlt.')
    build = root / '../../build/musikredaktion'
    build.mkdir(exist_ok=True)
    with exclusive_lease(build / 'ramp-runtime.lock'):
        prepare(root, manifest_path, manifest)


def prepare(root, manifest_path, manifest):
    build = root / '../../build/musikredaktion'
    cache = root / '../../build/musikredaktion/ramp-runtime-archives'
    output = root / '../../build/musikredaktion/ramp-runtime'
    worker = root / 'project/MusikSchnitt/Ramp/SeparateVocals.py'
    notices = root / 'project/MusikSchnitt/Ramp/Lizenzen'
    inputs = hashlib.sha256()
    for source in [manifest_path, Path(__file__), root / 'project/scripts/Prepare-RampRuntime.ps1', worker, *sorted(notices.rglob('*'))]:
        if source.is_file():
            inputs.update(source.relative_to(root).as_posix().encode('utf-8') + b'\0' + source.read_bytes() + b'\0')
    fingerprint = inputs.hexdigest()
    if valid_cache(output, fingerprint):
        print('Ramp-Runtime: vollständiges Dateiinventar und Eingaben unverändert geprüft.', flush=True)
        return
    cache.mkdir(parents=True, exist_ok=True)
    stage = build / ('ramp-runtime-stage-' + uuid.uuid4().hex)
    try:
        extract(root, manifest_path, manifest, cache, stage, worker, notices, fingerprint)
        if not valid_cache(stage, fingerprint):
            raise ValueError('Die vorbereitete Ramp-Runtime ist unvollständig.')
        previous = build / ('ramp-runtime-previous-' + uuid.uuid4().hex)
        if output.exists():
            output.rename(previous)
        try:
            stage.rename(output)
        except OSError:
            if previous.exists():
                previous.rename(output)
            raise
        recycle(previous, build)
        print('Ramp-Runtime vollständig aus geprüften Archiven vorbereitet.', flush=True)
    finally:
        recycle(stage, build)


def extract(root, manifest_path, manifest, cache, output, worker, notices, fingerprint):
    site = output / 'Lib/site-packages'
    site.mkdir(parents=True, exist_ok=True)

    def acquire(asset):
        name = asset['filename']
        if Path(name).name != name or '/' in name or '\\' in name or ':' in name:
            raise ValueError('Ungültiger Archivname.')
        target = cache / name
        if not target.is_file() or digest(target) != asset['sha256']:
            temporary = target.with_suffix(target.suffix + '.download')
            print('Lade Ramp-Komponente:', asset['name'], asset['version'], flush=True)
            with urllib.request.urlopen(asset['url'], timeout=90) as response, temporary.open('wb') as destination:
                shutil.copyfileobj(response, destination)
            if digest(temporary) != asset['sha256']:
                raise ValueError('Prüfsumme stimmt nicht: ' + name)
            temporary.replace(target)
        return target

    # Kleine Parallelität, danach deterministische Reihenfolge beim Entpacken.
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        archives = list(pool.map(acquire, manifest))
    for asset, archive in zip(manifest, archives):
        kind = asset['kind']
        if kind in ('python', 'wheel'):
            destination = output if kind == 'python' else site
            with zipfile.ZipFile(archive) as bundle:
                for item in bundle.infolist():
                    target = destination / item.filename
                    if '\\' in item.filename or ':' in item.filename or not target.resolve().is_relative_to(destination.resolve()):
                        raise ValueError('Archivpfad verlässt die Runtime.')
                bundle.extractall(destination)
        elif kind == 'source':
            # Demucs ist reines Python. Keine setup.py-Ausführung oder fremde Build-Abhängigkeit.
            with tarfile.open(archive, 'r:gz') as bundle:
                members = [m for m in bundle.getmembers() if '/demucs/' in m.name and m.isfile()]
                for member in members:
                    relative = Path('demucs') / member.name.split('/demucs/', 1)[1]
                    target = site / relative
                    if not target.resolve().is_relative_to(site.resolve()):
                        raise ValueError('Quellpfad verlässt die Runtime.')
                    target.parent.mkdir(parents=True, exist_ok=True)
                    with bundle.extractfile(member) as source, target.open('wb') as destination:
                        shutil.copyfileobj(source, destination)
                license_member = next(m for m in bundle.getmembers() if m.isfile() and m.name.endswith('/LICENSE'))
                licenses = output / 'Lizenzen'
                licenses.mkdir(exist_ok=True)
                with bundle.extractfile(license_member) as source:
                    (licenses / 'Demucs-MIT.txt').write_bytes(source.read())
        elif kind == 'model':
            models = output / 'Modelle'
            models.mkdir(exist_ok=True)
            shutil.copyfile(archive, models / asset['filename'])
        elif kind == 'vcrt':
            with zipfile.ZipFile(archive) as bundle:
                license_dir = output / 'Lizenzen'
                license_dir.mkdir(exist_ok=True)
                (license_dir / 'VCLibs-AppxManifest.xml').write_bytes(bundle.read('AppxManifest.xml'))
                for item in bundle.infolist():
                    if item.filename.startswith(('msvcp140', 'concrt140', 'vcomp140')) and item.filename.endswith('.dll'):
                        (output / item.filename).write_bytes(bundle.read(item))
        else:
            raise ValueError('Unbekannte Archivart.')
    # _pth isoliert Modulpfade von Benutzerprofil, PATH und fremden Python-Installationen.
    python = next(asset for asset in manifest if asset['kind'] == 'python')
    python_name = 'python' + ''.join(python['version'].split('.')[:2])
    (output / (python_name + '._pth')).write_text(python_name + '.zip\n.\nLib/site-packages\n', encoding='ascii')
    shutil.copyfile(manifest_path, output / 'runtime-manifest.json')
    shutil.copyfile(worker, output / 'SeparateVocals.py')
    shutil.copytree(notices, output / 'Lizenzen', dirs_exist_ok=True)
    # Wheel-Lizenztexte bleiben vollständig im Paket; zusätzlich ein eindeutiger
    # Herkunftsindex für Modelle, Interpreter und sämtliche Python-Komponenten.
    inventory = [{'path': path.relative_to(output).as_posix(), 'size': path.stat().st_size, 'sha256': digest(path)}
                 for path in sorted(output.rglob('*')) if path.is_file()
                 and path.name != 'runtime-files.json' and '__pycache__' not in path.parts]
    (output / 'runtime-files.json').write_text(json.dumps({'schema': 2, 'inputSha256': fingerprint, 'files': inventory}, indent=2), encoding='utf-8')


if __name__ == '__main__':
    main()
