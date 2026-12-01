"""Lokaler Release mit passwortgeschützter Sicherung, ohne GitHub-Secrets."""
import argparse
from contextlib import contextmanager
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
import zipfile
import runpy

CERTIFICATE = '3b4a029b8aec50d3a35e12c80a85f7672d14c82edda374f4f72a7af9d53b2907'
MEMBERS = {'solvex-release', 'signing.json', 'WIEDERHERSTELLUNG.txt'}


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def decode_archive(data):
    require(len(data) <= 2 * 1024 * 1024, 'Die Signiersicherung ist unerwartet groß.')
    with tarfile.open(fileobj=io.BytesIO(data), mode='r:') as archive:
        members = archive.getmembers()
        require(len(members) == len(MEMBERS) and {m.name for m in members} == MEMBERS
                and all(m.isfile() and 0 <= m.size <= 1024 * 1024 for m in members),
                'Die Signiersicherung enthält unerwartete Einträge.')
        key = archive.extractfile('solvex-release').read()
        metadata = json.loads(archive.extractfile('signing.json').read().decode('utf-8'))
    require(hashlib.sha256(key).hexdigest() == metadata.get('keystoreSha256'),
            'Die Schlüsselbytes stimmen nicht mit der Sicherung überein.')
    require(metadata.get('certificateSha256') == CERTIFICATE,
            'Die Sicherung gehört nicht zur bestätigten Signieridentität.')
    require(all(isinstance(metadata.get(k), str) and metadata[k]
                for k in ['keyAlias', 'keyPassword', 'storePassword']),
            'Die Sicherung enthält keine vollständige Signierkonfiguration.')
    return key, metadata


def property_value(value):
    # Java-Properties ohne Verlust von Leerzeichen, Backslashes oder Umlauten.
    return ''.join('\\u%04x' % ord(c) if ord(c) <= 0xffff else c for c in str(value))


def gpg_path(value, executable):
    value = str(value).replace('\\', '/')
    if os.name == 'nt' and '/Git/usr/bin/' in str(executable).replace('\\', '/') and re.match(r'^[A-Za-z]:/', value):
        return '/' + value[0].lower() + value[2:]
    return value


@contextmanager
def restored_signing(backup, password, gpg):
    with tempfile.TemporaryDirectory(prefix='radio-signing-') as temporary:
        area = Path(temporary)
        if os.name == 'nt':
            account = subprocess.check_output(['whoami'], text=True).strip()
            secured = subprocess.run(['icacls', str(area), '/inheritance:r', '/grant:r',
                                     account + ':(OI)(CI)F', '*S-1-5-18:(OI)(CI)F'], capture_output=True)
            require(secured.returncode == 0, 'Der temporäre Signierbereich konnte nicht geschützt werden.')
        else:
            area.chmod(0o700)
        home = area / 'gnupg'
        home.mkdir(mode=0o700)
        try:
            decoded = subprocess.run([gpg, '--no-options', '--homedir', gpg_path(home, gpg),
                '--batch', '--yes', '--pinentry-mode', 'loopback', '--passphrase-fd', '0',
                '--decrypt', gpg_path(backup, gpg)], input=password.encode('utf-8') + b'\n',
                capture_output=True, timeout=90)
            require(decoded.returncode == 0, 'Die Sicherung konnte nicht entschlüsselt werden.')
            key, metadata = decode_archive(decoded.stdout)
            keyfile = area / 'solvex-release'
            keyfile.write_bytes(key)
            config = area / 'keystore.properties'
            values = dict(storeFile=str(keyfile), **{k: metadata[k] for k in ['keyAlias', 'keyPassword', 'storePassword']})
            config.write_text(''.join(k + '=' + property_value(v) + '\n' for k, v in values.items()), encoding='utf-8')
            yield config
        finally:
            gpgconf = Path(gpg).with_name('gpgconf.exe' if os.name == 'nt' else 'gpgconf')
            if gpgconf.is_file():
                subprocess.run([str(gpgconf), '--homedir', gpg_path(home, gpg), '--kill', 'gpg-agent'],
                               capture_output=True, timeout=30)
            # Ausschließlich kurzlebige entschlüsselte Geheimniskopien: kein Papierkorb.
            # TemporaryDirectory entfernt den Bereich auch nach fehlgeschlagenem Build.


def verify_apks(repository, project, metadata):
    from types import SimpleNamespace
    verification = SimpleNamespace(**runpy.run_path(str(Path(__file__).with_name('verify-signing-backup.py'))))
    local = project / 'local.properties'
    sdk = os.environ.get('ANDROID_HOME') or os.environ.get('ANDROID_SDK_ROOT')
    if not sdk and local.is_file():
        sdk = verification.properties(local.read_text(encoding='utf-8-sig')).get('sdk.dir')
    verification.require(bool(sdk), 'Android SDK für die APK-Signaturprüfung fehlt.')
    versions = [path for path in (Path(sdk) / 'build-tools').iterdir()
                if (path / ('apksigner.bat' if os.name == 'nt' else 'apksigner')).is_file()]
    verification.require(bool(versions), 'Android Build Tools für die Signaturprüfung fehlen.')
    tools = max(versions, key=lambda p: tuple(map(int, re.findall(r'\d+', p.name))))
    properties_file = project / 'gradle.properties'
    expected = verification.properties(properties_file.read_text(encoding='utf-8'))
    settings = next((project / name for name in ['settings.gradle.kts', 'settings.gradle'] if (project / name).is_file()), None)
    modules = set()
    if settings:
        for declaration in re.findall(r'\binclude\s*\(([^)]+)\)', settings.read_text(encoding='utf-8')):
            modules.update(re.findall(r'["\x27](:?[A-Za-z0-9_:-]+)["\x27]', declaration))
    verification.require(bool(modules), 'Die installierbaren Gradle-Module konnten nicht bestimmt werden.')
    # Gradle legt jede Modulausgabe ausschließlich unter <Repository-Stamm>/build/android-radio/<Modul> ab.
    output_root = repository.resolve().parents[1] / 'build' / 'android-radio'
    roots = {output_root / name.strip(':').split(':')[-1] for name in modules}
    files = {path for folder in roots if folder.exists() for path in folder.glob('outputs/apk/**/output-metadata.json')}
    apks = set()
    for path in files:
        output = json.loads(path.read_text(encoding='utf-8'))
        if not output.get('variantName', '').lower().endswith('release'):
            continue
        for element in output.get('elements', []):
            if str(element.get('versionName')) != expected.get('release.versionName'):
                continue
            name = element.get('outputFile', '')
            verification.require(Path(name).name == name and name.endswith('.apk'), 'Ungültiges APK-Ausgabeziel.')
            apks.add(path.parent / name)
    verification.require(bool(apks), 'Keine zur aktuellen Version gehörende Release-APK erzeugt.')
    for apk in apks:
        command = ['cmd.exe', '/d', '/c', str(tools / 'apksigner.bat')] if os.name == 'nt' else [str(tools / 'apksigner')]
        result = verification.run(command + ['verify', '--print-certs', str(apk)])
        text = result.stdout.decode('utf-8', errors='replace')
        certificates = re.findall(r'certificate SHA-256 digest:\s*([a-fA-F0-9]+)', text)
        verification.require(result.returncode == 0 and certificates and
            all(value.lower() == metadata['certificateSha256'].lower() for value in certificates),
            'Release-APK ist nicht mit der erwarteten Signieridentität gültig signiert.')
        aapt = tools / ('aapt2.exe' if os.name == 'nt' else 'aapt2')
        result = verification.run([str(aapt), 'dump', 'badging', str(apk)])
        info = result.stdout.decode('utf-8', errors='replace')
        verification.require(result.returncode == 0 and
            f"versionName='{expected['release.versionName']}'" in info and
            f"versionCode='{expected['release.versionCode']}'" in info,
            'Paketversion und zentrale Versionskonfiguration stimmen nicht überein.')
        with zipfile.ZipFile(apk) as package:
            verification.require(not any(Path(name).name in {'solvex-release', 'signing.json', 'keystore.properties'}
                or name.endswith(('.gpg', '.jks', '.keystore')) for name in package.namelist()),
                'Signiermaterial darf nicht in der APK enthalten sein.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--export-directory', '--export-dir', type=Path,
                        help='Nur bei ausdrücklich gewünschter zusätzlicher lokaler APK-Ablage.')
    parser.add_argument('--password-env', help='Name einer geschützten Passwortvariable; niemals das Passwort als Argument.')
    parser.add_argument('--verify-only', action='store_true', help='Nur Sicherung und echte Signierprobe prüfen.')
    parser.add_argument('--tasks', nargs='+', help='Ausdrücklich gewählte Gradle-Aufgaben statt des vollständigen Standardprüflaufs.')
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[2]
    gpg = os.environ.get('SIGNING_GPG') or shutil.which('gpg')
    if not gpg and os.name == 'nt':
        candidate = Path(os.environ.get('ProgramFiles', 'C:/Program Files')) / 'Git/usr/bin/gpg.exe'
        if candidate.is_file():
            gpg = str(candidate)
    require(gpg, 'GnuPG muss über PATH, Git für Windows oder SIGNING_GPG bereitstehen.')
    if args.tasks:
        require(all(re.fullmatch(r'[A-Za-z0-9:_-]+', task) for task in args.tasks), 'Ungültige Gradle-Aufgabe.')
    if not args.export_directory:
        export_file = root / 'project/release-export.properties'
        if export_file.is_file():
            import runpy
            reader = runpy.run_path(str(Path(__file__).with_name('verify-signing-backup.py')))['properties']
            export = reader(export_file.read_text(encoding='utf-8-sig'))
            require(set(export) <= {'exportDir'}, 'Die Exportkonfiguration darf ausschließlich exportDir enthalten.')
            if export.get('exportDir'):
                args.export_directory = Path(export['exportDir']).expanduser()
    # Der Eingang ist nur für geschützte automatisierte Prüfungen vorgesehen; niemals als CLI-Argument.
    password_name = args.password_env or 'RADIO_SIGNING_BACKUP_PASSWORD'
    require(re.fullmatch(r'[A-Za-z_][A-Za-z0-9_]*', password_name), 'Ungültiger Name der Passwortvariable.')
    password = os.environ.pop(password_name, None)
    os.environ.pop('RADIO_SIGNING_BACKUP_PASSWORD', None)
    require(not args.password_env or password, 'Die angegebene geschützte Passwortvariable ist leer.')
    password = password or getpass.getpass('Passwort der Signiersicherung: ')
    with restored_signing(Path(__file__).with_name('solvex-release-backup.tar.gpg'), password, gpg) as config:
        password = None
        environment = dict(os.environ, RADIO_SIGNING_PROPERTIES=str(config))
        if args.verify_only:
            environment['SIGNING_GPG'] = gpg
            command = [sys.executable, str(Path(__file__).with_name('verify-signing-backup.py')), '--local-config', str(config)]
        elif os.name == 'nt' and not args.tasks:
            shell = shutil.which('pwsh') or shutil.which('powershell')
            require(shell, 'PowerShell fehlt für den vollständigen lokalen Windows-Release.')
            command = [shell, '-NoProfile', '-File', str(root / 'project/tools/Build-Release.ps1')]
            command += ['-ExportDirectory', str(args.export_directory.resolve())] if args.export_directory else ['-SkipReleaseExport']
        else:
            wrapper = root / 'project' / ('gradlew.bat' if os.name == 'nt' else 'gradlew')
            command = [str(wrapper)] if os.name == 'nt' else ['sh', str(wrapper)]
            tasks = args.tasks or [':core:model:test', 'testDebugUnitTest', 'lintDebug', 'lintRelease',
                'verifyModuleDependencies', ':android:assembleRelease', ':wear:assembleRelease',
                'packageAndroidRelease', 'packageWearRelease']
            command += ['-p', 'project', '--no-daemon', '--no-configuration-cache', *tasks]
            if args.export_directory:
                if not args.tasks:
                    command += ['publishAndroidRelease', 'publishWearRelease']
                command += ['-Prelease.exportDir=' + str(args.export_directory.resolve())]
        result = subprocess.run(command, cwd=root, env=environment)
        require(result.returncode == 0, 'Der lokale Release-Build ist fehlgeschlagen.')
        if not args.verify_only:
            verify_apks(root, root / 'project', {'certificateSha256': CERTIFICATE})
    print(('Signiersicherung und Signierprobe' if args.verify_only else 'Lokaler Release') + ' bestanden; temporäre entschlüsselte Signierdaten entfernt.')


def cli():
    try:
        main()
    except (Exception, KeyboardInterrupt) as error:
        # Unterprozessausgaben, Passwörter und geheime Metadaten niemals weiterreichen.
        print('Release aus Sicherung fehlgeschlagen: ' + (str(error) if isinstance(error, RuntimeError)
              else type(error).__name__), file=sys.stderr)
        sys.exit(1)


if __name__ == '__main__':
    cli()
