"""Prüft den Passwort- und Secretweg der gemeinsamen Signierwerkzeuge ohne echte Geheimnisse."""
from pathlib import Path
import importlib.util
import base64
import os
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent


def load(name, filename):
    spec = importlib.util.spec_from_file_location(name, HERE / filename)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_config(directory, store_password='keystore'):
    key = directory / 'test-key'
    key.write_bytes(b'test-key')
    config = directory / 'keystore.properties'
    config.write_text(f'storeFile={key.as_posix()}\nstorePassword={store_password}\nkeyPassword=key\nkeyAlias=test\n', encoding='utf-8')
    return config


class SignierwerkzeugTests(unittest.TestCase):
    def test_passwort_kommt_aus_eingabe_dann_secret_dann_keystore(self):
        module = load('verify_password', 'verify_signing_backup.py')
        observed = []

        def capture(backup, password, gpg, home):
            observed.append(password)
            raise RuntimeError('Prüfung beendet')

        with tempfile.TemporaryDirectory() as directory:
            config = test_config(Path(directory))
            with patch.object(module.shutil, 'which', return_value='test-tool'), \
                 patch.object(module, 'read_backup', side_effect=capture), \
                 patch.object(module, 'stop_agent'), patch.dict(os.environ, {'JAVA_HOME': ''}, clear=True):
                for environment in ({}, {'ANDROID_SIGNING_BACKUP_PASSWORD': 'secret'}, {}):
                    with patch.dict(os.environ, environment), self.assertRaisesRegex(RuntimeError, 'Prüfung beendet'):
                        module.verify(Path(directory) / 'test.gpg', config,
                                      backup_password='archiv' if not observed else None)
        self.assertEqual(observed, ['archiv', 'secret', 'keystore'])

    def test_ci_sicherung_liegt_nur_in_geschützter_temporärer_datei(self):
        module = load('verify_secret', 'verify_signing_backup.py')
        seen = []

        def fake_verify(backup, local_config=None, backup_password=None, certificate_path=None):
            self.assertEqual(backup.read_bytes(), b'synthetische Sicherung')
            self.assertEqual(certificate_path, HERE / 'certificate.sha256')
            seen.append(backup)

        encoded = base64.b64encode(b'synthetische Sicherung').decode('ascii')
        with patch.object(module, 'verify', side_effect=fake_verify), \
             patch.dict(os.environ, {'GITHUB_ACTIONS': 'true', 'ANDROID_SIGNING_BACKUP_BASE64': encoded}, clear=True):
            module.verify_configured_backup()
        self.assertTrue(seen)
        self.assertFalse(seen[0].exists())
        with patch.dict(os.environ, {'GITHUB_ACTIONS': 'true'}, clear=True):
            with self.assertRaisesRegex(RuntimeError, 'ANDROID_SIGNING_BACKUP_BASE64'):
                module.verify_configured_backup()

    def test_lokaler_build_jedes_bereichs_nutzt_das_eingegebene_passwort(self):
        module = load('build_release', 'build_signed_release.py')
        # Erwartung aus denselben Daten wie areas(): jeder Bereich mit signing/release.json.
        expected = sorted(path.parents[1].name for path in HERE.parents[2].glob('project/*/signing/release.json'))
        self.assertTrue(expected)
        self.assertEqual(module.areas(), expected)
        metadata = {'storePassword': 'keystore', 'keyPassword': 'key', 'keyAlias': 'test'}
        with tempfile.TemporaryDirectory() as directory:
            backup = Path(directory) / 'test.gpg'
            backup.write_bytes(b'synthetisch')
            for area in module.areas():
                with self.subTest(area=area), \
                     patch.object(module, 'BACKUP', backup), \
                     patch.object(module.shutil, 'which', return_value='test-gpg'), \
                     patch.object(module.verification, 'read_backup', return_value=(b'test-key', metadata)), \
                     patch.object(module.verification, 'stop_agent'), \
                     patch.object(module.verification, 'verify') as verify:
                    module.build(area, 'archiv', verify_only=True)
                    self.assertEqual(verify.call_args.kwargs['backup_password'], 'archiv')

    def test_abweichendes_zertifikat_wird_abgelehnt(self):
        module = load('verify_certificate', 'verify_signing_backup.py')
        with tempfile.TemporaryDirectory() as directory:
            temp = Path(directory)
            config = test_config(temp, store_password='store')
            (temp / 'certificate.sha256').write_text('a' * 64, encoding='utf-8')
            with patch.object(module.shutil, 'which', return_value='test-tool'), \
                 patch.object(module, 'read_backup', return_value=(b'test-key', {'certificateSha256': 'b' * 64})), \
                 patch.object(module, 'stop_agent'), patch.dict(os.environ, {'JAVA_HOME': ''}, clear=True):
                with self.assertRaisesRegex(RuntimeError, 'Signieridentität'):
                    module.verify(temp / 'test.gpg', config, backup_password='archiv')

    def test_sicherung_wird_ohne_lokale_konfiguration_aus_sich_selbst_geprüft(self):
        module = load('verify_selbst', 'verify_signing_backup.py')
        with tempfile.TemporaryDirectory() as directory:
            temp = Path(directory)
            (temp / 'certificate.sha256').write_text('a' * 64, encoding='utf-8')
            metadata = {'certificateSha256': 'a' * 64, 'keystoreSha256': module.hashlib.sha256(b'test-key').hexdigest(),
                        'storePassword': 'store', 'keyAlias': 'test', 'keyPassword': 'key'}
            with patch.object(module.shutil, 'which', return_value='test-tool'),                  patch.object(module, 'read_backup', return_value=(b'test-key', metadata)),                  patch.object(module, 'run', side_effect=RuntimeError('keytool erreicht')),                  patch.object(module, 'stop_agent'), patch.dict(os.environ, {'JAVA_HOME': ''}, clear=True):
                with self.assertRaisesRegex(RuntimeError, 'keytool erreicht'):
                    module.verify(temp / 'test.gpg', backup_password='archiv')
                with self.assertRaisesRegex(RuntimeError, 'Passwort der Signiersicherung fehlt'):
                    module.verify(temp / 'test.gpg')

    def test_beide_werkzeuge_erwarten_die_sicherung_unter_local_signing(self):
        build = load('build_ort', 'build_signed_release.py')
        verify = load('verify_ort', 'verify_signing_backup.py')
        expected = HERE.parents[2] / '.local' / 'signing' / 'solvex-release-backup.tar.gpg'
        self.assertEqual(build.BACKUP, expected)
        seen = []
        with patch.object(verify.Path, 'is_file', return_value=True), \
             patch.object(verify, 'verify', side_effect=lambda backup, *a, **k: seen.append((backup, k))), \
             patch.dict(os.environ, {}, clear=True):
            verify.verify_configured_backup(password='archiv')
        self.assertEqual(seen[0][0], expected)
        # Auch lokal gilt der festgelegte Fingerabdruck des Bausteins, nicht eine Datei neben der Sicherung.
        self.assertEqual(seen[0][1]['certificate_path'], HERE / 'certificate.sha256')


if __name__ == '__main__':
    unittest.main()
