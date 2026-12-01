"""Prüft die verschlüsselte Sicherung und vorhandene CI-Secrets ohne Geheimnisausgabe."""
import base64
import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def properties(text):
    result = {}
    escapes = {'n': '\n', 'r': '\r', 't': '\t', 'f': '\f'}
    for line in text.splitlines():
        if '=' not in line or line.lstrip().startswith(('#', '!')):
            continue
        key, value = line.split('=', 1)
        value = re.sub(r'\\u([0-9a-fA-F]{4})|\\(.)', lambda m: chr(int(m[1], 16)) if m[1] else escapes.get(m[2], m[2]), value.lstrip())
        result[key.strip()] = value
    return result


def run(args, *, input=None, env=None):
    return subprocess.run(args, input=input, env=env, capture_output=True, timeout=90)


def gpg_path(path, executable):
    value = str(path).replace('\\', '/')
    if os.name == 'nt' and '/Git/usr/bin/' in str(executable).replace('\\', '/') and re.match(r'^[A-Za-z]:/', value):
        return '/' + value[0].lower() + value[2:]
    return value


def read_backup(backup, password, gpg, home):
    common = [gpg, '--no-options', '--homedir', gpg_path(home, gpg), '--batch', '--yes', '--pinentry-mode', 'loopback', '--passphrase-fd', '0']
    decoded = run(common + ['--decrypt', gpg_path(backup, gpg)], input=password.encode('utf-8') + b'\n')
    require(decoded.returncode == 0, 'Sicherung konnte nicht vollständig entschlüsselt werden.')
    require(len(decoded.stdout) <= 2 * 1024 * 1024, 'Signiersicherung ist unerwartet groß.')
    with tarfile.open(fileobj=io.BytesIO(decoded.stdout), mode='r:') as archive:
        members = archive.getmembers()
        require(len(members) == 3 and {m.name for m in members} == {'solvex-release', 'signing.json', 'WIEDERHERSTELLUNG.txt'}
                and all(m.isfile() and 0 <= m.size <= 1024 * 1024 for m in members), 'Sicherung hat einen unerwarteten Inhalt.')
        key_bytes = archive.extractfile('solvex-release').read()
        metadata = json.loads(archive.extractfile('signing.json').read().decode('utf-8'))
    require(hashlib.sha256(key_bytes).hexdigest() == metadata['keystoreSha256'], 'Wiederhergestellte Schlüsseldatei ist nicht bytegleich.')
    require(all(isinstance(metadata.get(k), str) and metadata[k] for k in ['storePassword', 'keyAlias', 'keyPassword', 'certificateSha256']), 'Signiermetadaten sind unvollständig.')
    return key_bytes, metadata


def stop_agent(gpg, home):
    suffix = '.exe' if os.name == 'nt' else ''
    gpgconf = str(Path(gpg).with_name('gpgconf' + suffix))
    if Path(gpgconf).is_file():
        run([gpgconf, '--homedir', gpg_path(home, gpg), '--kill', 'gpg-agent'])


def verify(backup, local_config=None):
    if local_config:
        config = properties(Path(local_config).read_text(encoding='utf-8-sig'))
        key_path = Path(config.get('storeFile', ''))
        if not key_path.is_absolute():
            key_path = Path(local_config).resolve().parent / key_path
        require(key_path.is_file(), 'Lokale Schlüsseldatei fehlt.')
        raw = key_path.read_bytes()
    else:
        raw = base64.b64decode(os.environ.get('ANDROID_KEYSTORE_BASE64', ''), validate=True)
        config = properties(base64.b64decode(os.environ.get('ANDROID_SIGNING_PROPERTIES_BASE64', ''), validate=True).decode('utf-8-sig'))
    require(raw and all(config.get(k) for k in ['storePassword', 'keyAlias', 'keyPassword']), 'Erforderliche Signatur-Secrets fehlen.')
    gpg = os.environ.get('SIGNING_GPG') or shutil.which('gpg')
    require(gpg, 'GnuPG fehlt.')
    java_bin = Path(os.environ['JAVA_HOME']) / 'bin' if os.environ.get('JAVA_HOME') else None
    suffix = '.exe' if os.name == 'nt' else ''
    keytool = str(java_bin / ('keytool' + suffix)) if java_bin else shutil.which('keytool')
    jarsigner = str(java_bin / ('jarsigner' + suffix)) if java_bin else shutil.which('jarsigner')
    require(keytool and jarsigner, 'JDK-Werkzeuge fehlen.')
    with tempfile.TemporaryDirectory(prefix='signing-verification-') as temporary:
        home = Path(temporary) / 'gnupg'
        home.mkdir(mode=0o700)
        try:
            key_bytes, metadata = read_backup(backup, config['storePassword'], gpg, home)
            require(key_bytes == raw, 'GitHub-Keystore und entschlüsselte Sicherung unterscheiden sich.')
            require(hashlib.sha256(key_bytes).hexdigest() == metadata['keystoreSha256'], 'Wiederhergestellte Schlüsseldatei ist nicht bytegleich.')
            require(all(metadata[k] == config[k] for k in ['storePassword', 'keyAlias', 'keyPassword']), 'Signaturdaten stimmen nicht überein.')
            keyfile = Path(temporary) / 'solvex-release'
            keyfile.write_bytes(key_bytes)
            environment = dict(os.environ, VERIFY_STORE_PASSWORD=config['storePassword'], VERIFY_KEY_PASSWORD=config['keyPassword'])
            result = run([keytool, '-J-Duser.language=en', '-J-Duser.country=US', '-list', '-v', '-keystore', str(keyfile), '-alias', config['keyAlias'], '-storepass:env', 'VERIFY_STORE_PASSWORD'], env=environment)
            require(result.returncode == 0, 'Keystore oder Alias kann nicht geöffnet werden.')
            fingerprints = re.findall(r'SHA256:\s*([A-Fa-f0-9:]+)', result.stdout.decode('utf-8', errors='replace'))
            require(fingerprints and fingerprints[0].replace(':', '').lower() == metadata['certificateSha256'], 'Signaturzertifikat stimmt nicht überein.')
            import zipfile
            unsigned = Path(temporary) / 'probe.jar'
            signed = Path(temporary) / 'probe-signed.jar'
            with zipfile.ZipFile(unsigned, 'w') as archive:
                archive.writestr('probe.txt', 'Künstliche Signierprobe ohne App- oder Nutzerdaten.\n')
            result = run([jarsigner, '-keystore', str(keyfile), '-storepass:env', 'VERIFY_STORE_PASSWORD', '-keypass:env', 'VERIFY_KEY_PASSWORD', '-signedjar', str(signed), str(unsigned), config['keyAlias']], env=environment)
            require(result.returncode == 0, 'Privater Schlüssel konnte die Probe nicht signieren.')
            result = run([jarsigner, '-J-Duser.language=en', '-verify', str(signed)])
            require(result.returncode == 0 and b'jar verified' in result.stdout.lower(), 'Signierte Probe ist nicht gültig.')
            print('BESTANDEN: GPG-Sicherung wiederhergestellt, bereitgestellte Signierdaten bytegleich, Zertifikat und echte Signierprobe gültig.')
        finally:
            stop_agent(gpg, home)


if __name__ == '__main__':
    try:
        parser = argparse.ArgumentParser(description=__doc__)
        parser.add_argument('--local-config', type=Path, help='Ignorierte lokale Signierkonfiguration statt CI-Umgebungsvariablen prüfen.')
        parser.add_argument('--archive', type=Path, default=Path(__file__).with_name('solvex-release-backup.tar.gpg'),
                            help='Geschützte verschlüsselte Signiersicherung für diesen Prüflauf.')
        args = parser.parse_args()
        verify(args.archive, args.local_config)
    except Exception as error:
        # Keine Werte, Unterprozessausgaben oder Tracebacks mit Geheimnissen ausgeben.
        print('Signiersicherung-Prüfung fehlgeschlagen: ' + (str(error) if isinstance(error, RuntimeError) else type(error).__name__), file=sys.stderr)
        sys.exit(1)
