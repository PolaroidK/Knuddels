"""Prüft die gemeinsame verschlüsselte Signiersicherung ohne Geheimnisausgabe.

Ohne --local-config prüft es die Sicherung aus sich selbst: entschlüsseln, Zertifikat, echte Signierprobe.
Mit --local-config gleicht es zusätzlich eine lokale Signierkonfiguration bytegenau mit der Sicherung ab.
"""
import base64
import argparse
import getpass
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
    with tarfile.open(fileobj=io.BytesIO(decoded.stdout), mode='r:') as archive:
        members = archive.getmembers()
        require({m.name for m in members} == {'solvex-release', 'signing.json', 'WIEDERHERSTELLUNG.txt'} and all(m.isfile() for m in members), 'Sicherung hat einen unerwarteten Inhalt.')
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


def verify(backup, local_config=None, backup_password=None, certificate_path=None):
    if local_config:
        config = properties(Path(local_config).read_text(encoding='utf-8-sig'))
        key_path = Path(config.get('storeFile', ''))
        if not key_path.is_absolute():
            # Relative Angaben gelten wie in Gradle vom App-Modul des Bereichs aus.
            key_path = Path(local_config).resolve().parent / 'app' / key_path
        require(key_path.is_file(), 'Lokale Schlüsseldatei fehlt.')
        raw = key_path.read_bytes()
        require(raw and all(config.get(k) for k in ['storePassword', 'keyAlias', 'keyPassword']), 'Lokale Signierkonfiguration ist unvollständig.')
    else:
        raw = config = None
    password = backup_password or os.environ.get('ANDROID_SIGNING_BACKUP_PASSWORD') or (config['storePassword'] if config else None)
    require(password, 'Passwort der Signiersicherung fehlt.')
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
            key_bytes, metadata = read_backup(backup, password, gpg, home)
            if config is None:
                raw, config = key_bytes, metadata
            expected = (certificate_path or backup.with_name('certificate.sha256')).read_text(encoding='utf-8').strip().lower()
            require(re.fullmatch(r'[0-9a-f]{64}', expected) is not None and metadata['certificateSha256'].lower() == expected,
                    'Die Sicherung entspricht nicht der festgelegten Solvex-Signieridentität.')
            require(key_bytes == raw, 'Lokale Schlüsseldatei und entschlüsselte Sicherung unterscheiden sich.')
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
            print('BESTANDEN: GPG-Sicherung wiederhergestellt, Signierdaten bytegleich, Zertifikat und echte Signierprobe gültig.')
        finally:
            stop_agent(gpg, home)


def verify_configured_backup(local_config=None, password=None):
    backup = Path(__file__).resolve().parents[3] / '.local' / 'signing' / 'solvex-release-backup.tar.gpg'
    encoded = os.environ.get('ANDROID_SIGNING_BACKUP_BASE64', '')
    supplied_path = os.environ.get('ANDROID_SIGNING_BACKUP_FILE', '')
    if not local_config and supplied_path:
        path = Path(supplied_path)
        require(path.is_file(), 'Die bereitgestellte Signiersicherung fehlt.')
        return verify(path, backup_password=password, certificate_path=Path(__file__).with_name('certificate.sha256'))
    if local_config or not encoded:
        require(local_config or os.environ.get('GITHUB_ACTIONS') != 'true',
                'Das Secret ANDROID_SIGNING_BACKUP_BASE64 fehlt.')
        require(backup.is_file(), 'Die lokale verschlüsselte Signiersicherung fehlt.')
        return verify(backup, local_config, backup_password=password, certificate_path=Path(__file__).with_name('certificate.sha256'))
    data = base64.b64decode(encoded, validate=True)
    require(data, 'Die verschlüsselte Signiersicherung ist leer.')
    with tempfile.TemporaryDirectory(prefix='signing-backup-') as temporary:
        path = Path(temporary) / 'backup.gpg'
        descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(descriptor, 'wb') as stream:
            stream.write(data)
        return verify(path, backup_password=password, certificate_path=Path(__file__).with_name('certificate.sha256'))


if __name__ == '__main__':
    try:
        parser = argparse.ArgumentParser(description=__doc__)
        parser.add_argument('--local-config', type=Path, help='Ignorierte lokale Signierkonfiguration zusätzlich mit der Sicherung abgleichen.')
        args = parser.parse_args()
        password = None
        if not args.local_config and not os.environ.get('ANDROID_SIGNING_BACKUP_PASSWORD'):
            password = getpass.getpass('Passwort der verschlüsselten Signiersicherung: ')
        verify_configured_backup(args.local_config, password)
    except Exception as error:
        # Keine Werte, Unterprozessausgaben oder Tracebacks mit Geheimnissen ausgeben.
        print('Signiersicherung-Prüfung fehlgeschlagen: ' + (str(error) if isinstance(error, RuntimeError) else type(error).__name__), file=sys.stderr)
        sys.exit(1)
