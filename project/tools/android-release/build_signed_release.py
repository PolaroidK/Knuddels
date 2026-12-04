"""Baut und signiert einen Android-Bereich lokal aus der gemeinsamen verschlüsselten Sicherung.

Die verschlüsselte Sicherung liegt ignoriert unter .local/signing/solvex-release-backup.tar.gpg;
ANDROID_SIGNING_BACKUP_FILE nennt bei Bedarf einen anderen Ort. Entschlüsselte Dateien
existieren nur während des Aufrufs; die Signierkonfiguration liegt dafür kurzlebig unter
.local/<bereich>/keystore.properties. Die bereichseigenen Angaben (Produkt, Paket, APKs,
Gradle-Tasks) stehen in project/<bereich>/signing/release.json.
"""
import argparse
import getpass
import importlib.util
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
sys.dont_write_bytecode = True

HERE = Path(__file__).resolve().parent
REPOSITORY = HERE.parents[2]
# Standardort der Sicherung; ANDROID_SIGNING_BACKUP_FILE übersteuert ihn (etwa im Release-Weg).
BACKUP = REPOSITORY / '.local' / 'signing' / 'solvex-release-backup.tar.gpg'
CERTIFICATE = HERE / 'certificate.sha256'


def load_module(name, filename):
    spec = importlib.util.spec_from_file_location(name, HERE / filename)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


verification = load_module('signing_verification', 'verify_signing_backup.py')


def areas():
    return sorted(path.parents[1].name for path in (REPOSITORY / 'project').glob('*/signing/release.json'))


def area_config(area):
    project = REPOSITORY / 'project' / area
    config = json.loads((project / 'signing' / 'release.json').read_text(encoding='utf-8'))
    verification.require(config.get('apks') and config.get('paket') and config.get('gradleTasks'),
                         f'release.json von {area} ist unvollständig.')
    return project, config


def deliver(area, config, apks):
    """Legt die geprüften APKs unter ihrem Auslieferungsnamen in build/<bereich>/delivery/<Art>/ ab."""
    version = verification.properties((REPOSITORY / 'project' / area / 'gradle.properties').read_text(encoding='utf-8'))['release.versionName']
    target = REPOSITORY / 'build' / area / 'delivery'
    shutil.rmtree(target, ignore_errors=True)
    delivered = []
    for entry, apk in apks:
        name = entry['datei'].format(version=version)
        verification.require(Path(name).name == name and name.endswith('.apk'), 'Ungültiger Auslieferungsname in release.json.')
        destination = target / entry['art'] / name
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(apk, destination)
        delivered.append(destination)
    return delivered


def property_value(value):
    # Auch führende Leerzeichen und Sonderzeichen bleiben in Java-Properties erhalten.
    return ''.join('\\' + c if c in '\\:=#! ' else {'\n': '\\n', '\r': '\\r', '\t': '\\t'}.get(c, c) for c in value)


def build_tools(project):
    local = project / 'local.properties'
    sdk = os.environ.get('ANDROID_HOME') or os.environ.get('ANDROID_SDK_ROOT')
    if not sdk and local.is_file():
        sdk = verification.properties(local.read_text(encoding='utf-8-sig')).get('sdk.dir')
    verification.require(bool(sdk), 'Android SDK für die APK-Signaturprüfung fehlt.')
    versions = [path for path in (Path(sdk) / 'build-tools').iterdir()
                if (path / ('apksigner.bat' if os.name == 'nt' else 'apksigner')).is_file()]
    verification.require(bool(versions), 'Android Build Tools für die Signaturprüfung fehlen.')
    return max(versions, key=lambda p: tuple(map(int, re.findall(r'\d+', p.name))))


def verify_apks(area, project, config, certificate):
    tools = build_tools(project)
    expected = verification.properties((project / 'gradle.properties').read_text(encoding='utf-8'))
    version, code = expected.get('release.versionName'), expected.get('release.versionCode')
    apks = []
    for entry in config['apks']:
        folder = REPOSITORY / 'build' / area / entry['modul'] / 'outputs' / 'apk' / 'release'
        output = json.loads((folder / 'output-metadata.json').read_text(encoding='utf-8'))
        elements = output.get('elements', [])
        verification.require(output.get('variantName') == 'release' and len(elements) == 1,
                             f'Release-Ausgabe von {entry["modul"]} ist nicht eindeutig.')
        element = elements[0]
        verification.require(str(element.get('versionName')) == version and str(element.get('versionCode')) == code,
                             f'APK-Metadaten von {entry["modul"]} passen nicht zur zentralen Version.')
        name = element.get('outputFile', '')
        verification.require(Path(name).name == name and name.endswith('.apk'), 'Ungültiges APK-Ausgabeziel.')
        apk = folder / name
        command = ['cmd.exe', '/d', '/c', str(tools / 'apksigner.bat')] if os.name == 'nt' else [str(tools / 'apksigner')]
        result = verification.run(command + ['verify', '--print-certs', str(apk)])
        certificates = re.findall(r'certificate SHA-256 digest:\s*([a-fA-F0-9]+)', result.stdout.decode('utf-8', errors='replace'))
        verification.require(result.returncode == 0 and certificates and all(c.lower() == certificate for c in certificates),
                             f'{name} ist nicht mit der erwarteten Signieridentität gültig signiert.')
        result = verification.run([str(tools / ('aapt2.exe' if os.name == 'nt' else 'aapt2')), 'dump', 'badging', str(apk)])
        info = result.stdout.decode('utf-8', errors='replace')
        verification.require(result.returncode == 0 and f"package: name='{config['paket']}'" in info and
                             f"versionName='{version}'" in info and f"versionCode='{code}'" in info,
                             f'Paket, Version und Build von {name} stimmen nicht überein.')
        with zipfile.ZipFile(apk) as package:
            names = package.namelist()
            verification.require(not any(Path(n).name in {'solvex-release', 'signing.json', 'keystore.properties'}
                                         or n.endswith(('.gpg', '.jks', '.keystore')) for n in names),
                                 'Signiermaterial darf nicht in der APK enthalten sein.')
            missing = [asset for asset in entry.get('assets', []) if asset not in names]
            verification.require(not missing, f'In {name} fehlen: {", ".join(missing)}.')
        apks.append((entry, apk))
    return apks


def build(area, password, *, verify_only=False, tasks=None):
    project, config = area_config(area)
    backup = Path(os.environ.get('ANDROID_SIGNING_BACKUP_FILE') or BACKUP)
    gpg = os.environ.get('SIGNING_GPG') or shutil.which('gpg')
    if not gpg and os.name == 'nt':
        candidate = Path(os.environ.get('ProgramFiles', 'C:/Program Files')) / 'Git/usr/bin/gpg.exe'
        if candidate.is_file():
            gpg = str(candidate)
    verification.require(bool(gpg), 'GnuPG fehlt.')
    verification.require(bool(password), 'Entschlüsselungspasswort fehlt.')
    verification.require(backup.is_file(), 'Die lokale verschlüsselte Signiersicherung fehlt.')
    keystore_config = REPOSITORY / '.local' / area / 'keystore.properties'
    if not verify_only:
        verification.require(not keystore_config.exists(), f'.local/{area}/keystore.properties ist bereits vorhanden und wird nicht überschrieben.')
        ignored = subprocess.run(['git', '-C', str(REPOSITORY), 'check-ignore', '--quiet', str(keystore_config)], capture_output=True)
        verification.require(ignored.returncode == 0, 'Temporäre Signierkonfiguration ist nicht durch .gitignore geschützt.')
    written = False
    try:
        with tempfile.TemporaryDirectory(prefix='android-local-signing-') as temporary:
            temporary = Path(temporary)
            home = temporary / 'gnupg'
            home.mkdir(mode=0o700)
            try:
                raw, metadata = verification.read_backup(backup, password, gpg, home)
            finally:
                verification.stop_agent(gpg, home)
            key = temporary / 'solvex-release'
            key.write_bytes(raw)
            key.chmod(0o600)
            values = {'storeFile': key.as_posix(), **{name: metadata[name] for name in ['storePassword', 'keyAlias', 'keyPassword']}}
            contents = ''.join(f'{name}={property_value(value)}\n' for name, value in values.items())
            check_config = temporary / 'keystore.properties'
            check_config.write_text(contents, encoding='utf-8', newline='\n')
            check_config.chmod(0o600)
            previous_gpg = os.environ.get('SIGNING_GPG')
            os.environ['SIGNING_GPG'] = gpg
            try:
                verification.verify(backup, check_config, backup_password=password, certificate_path=CERTIFICATE)
            finally:
                if previous_gpg is None:
                    os.environ.pop('SIGNING_GPG', None)
                else:
                    os.environ['SIGNING_GPG'] = previous_gpg
            if verify_only:
                return
            keystore_config.parent.mkdir(parents=True, exist_ok=True)
            with keystore_config.open('x', encoding='utf-8', newline='\n') as output:
                written = True
                output.write(contents)
            keystore_config.chmod(0o600)
            tasks = tasks or config['gradleTasks']
            verification.require(all(re.fullmatch(r'[A-Za-z0-9:_-]+', task) for task in tasks), 'Ungültiger Gradle-Task.')
            command = ['cmd.exe', '/d', '/c', 'gradlew.bat'] if os.name == 'nt' else ['./gradlew']
            result = subprocess.run(command + ['--no-daemon', '--no-configuration-cache', *tasks], cwd=project)
            verification.require(result.returncode == 0, 'Der signierte lokale Build ist fehlgeschlagen.')
            apks = verify_apks(area, project, config, metadata['certificateSha256'].lower())
            for path in deliver(area, config, apks):
                print(f'Geprüft abgelegt: {path.relative_to(REPOSITORY).as_posix()}')
            if config.get('r8Diagnosen'):
                diagnostics = load_module('release_diagnostics', 'archive_diagnostics.py')
                for entry, apk in apks:
                    diagnostics.archive(REPOSITORY, apk, area, entry['modul'], config['paket'])
    finally:
        if written:
            # Selbst angelegte kurzlebige Klartextgeheimnisse niemals in den Papierkorb.
            keystore_config.unlink(missing_ok=True)


if __name__ == '__main__':
    try:
        parser = argparse.ArgumentParser(description=__doc__)
        parser.add_argument('--area', required=True, choices=areas(), help='Android-Bereich unter project/.')
        parser.add_argument('--password-env', help='Name einer geschützten Passwort-Umgebungsvariablen; niemals das Passwort als Argument angeben.')
        parser.add_argument('--verify-only', action='store_true', help='Entschlüsselung, Zertifikat und echte Signierprobe ohne App-Build prüfen.')
        parser.add_argument('--tasks', nargs='+', help='Gradle-Tasks; Standard aus release.json des Bereichs.')
        args = parser.parse_args()
        password = os.environ.get(args.password_env) if args.password_env else getpass.getpass('Passwort der verschlüsselten Signiersicherung: ')
        build(args.area, password, verify_only=args.verify_only, tasks=args.tasks)
        print('BESTANDEN: Signiersicherung genutzt; kurzlebige Schlüssel- und Konfigurationsdateien entfernt.')
    except Exception as error:
        print('Signierter Release fehlgeschlagen: ' + (str(error) if isinstance(error, RuntimeError) else type(error).__name__), file=sys.stderr)
        sys.exit(1)
