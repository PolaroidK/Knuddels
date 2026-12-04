"""Bezieht festgelegte Download-Werkzeuge und prüft ihre SHA-256-Werte."""
from pathlib import Path
import hashlib, json, shutil, urllib.request, zipfile
ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / '../../build/musikredaktion' / 'download-tools'
SOURCE = ROOT / 'src' / 'MusikDownload'
CACHE = ROOT / '../../build/musikredaktion' / 'download-tool-cache'
def sha(path):
    with path.open('rb') as stream: return hashlib.file_digest(stream, 'sha256').hexdigest()
def main():
    manifest = json.loads((SOURCE / 'tools-manifest.json').read_text(encoding='utf-8-sig'))
    DEST.mkdir(parents=True, exist_ok=True)
    CACHE.mkdir(parents=True, exist_ok=True)
    expected = manifest['files']
    if not all((DEST / name).is_file() and sha(DEST / name) == digest for name, digest in expected.items()):
        for tool in manifest['tools']:
            url = tool['download_url']; name = url.rsplit('/', 1)[-1]; archive = CACHE / name
            if not archive.is_file() or sha(archive) != tool['archive_sha256']:
                partial = archive.with_suffix(archive.suffix + '.partial')
                print('Lade Download-Werkzeug: ' + tool['name'], flush=True)
                request = urllib.request.Request(url, headers={'User-Agent': 'MischWerk-build/1.0'})
                with urllib.request.urlopen(request, timeout=90) as response, partial.open('wb') as stream: shutil.copyfileobj(response, stream, 1024*1024)
                if sha(partial) != tool['archive_sha256']: raise RuntimeError('Archivprüfsumme stimmt nicht: ' + name)
                partial.replace(archive)
            if tool['name'] == 'yt-dlp': shutil.copyfile(archive, DEST / 'yt-dlp.exe')
            else:
                with zipfile.ZipFile(archive) as package:
                    for member in package.infolist():
                        filename = Path(member.filename).name
                        if filename in expected: (DEST / filename).write_bytes(package.read(member))
    for name, digest in expected.items():
        if Path(name).name != name or not (DEST / name).is_file() or sha(DEST / name) != digest: raise RuntimeError('Download-Werkzeug fehlt oder ist beschädigt: ' + name)
    notices = DEST / 'licenses'; notices.mkdir(exist_ok=True)
    for path in (ROOT / 'licenses' / 'MusikDownload').iterdir():
        if path.is_file(): shutil.copyfile(path, notices / path.name)
    shutil.copyfile(SOURCE / 'tools-manifest.json', DEST / 'tools-manifest.json')
    print('Download-Werkzeuge und Lizenzbeigaben OK.')
if __name__ == '__main__': main()
