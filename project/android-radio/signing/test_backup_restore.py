"""Synthetische Archivangriffe und Geheimnisbereinigung ohne echte Schlüssel."""
import hashlib
import io
import json
from pathlib import Path
import runpy
import subprocess
import tarfile
import unittest
from unittest.mock import patch
from contextlib import contextmanager
import os
import tempfile

module = runpy.run_path(str(Path(__file__).with_name('build-from-backup.py')))


def archive(extra=None, metadata=None, link=False):
    data = io.BytesIO()
    values = {'keyAlias': 'synthetic', 'keyPassword': 'synthetic', 'storePassword': 'synthetic',
              'certificateSha256': module['CERTIFICATE'], 'keystoreSha256': hashlib.sha256(b'synthetic').hexdigest()}
    values.update(metadata or {})
    with tarfile.open(fileobj=data, mode='w') as target:
        entries = [('solvex-release', b'synthetic'), ('signing.json', json.dumps(values).encode()), ('WIEDERHERSTELLUNG.txt', b'test')]
        if extra:
            entries.append((extra, b'attack'))
        for name, value in entries:
            item = tarfile.TarInfo(name)
            item.size = len(value)
            if link and name == 'solvex-release':
                item.type = tarfile.SYMTYPE
                item.linkname = '../outside'
            target.addfile(item, io.BytesIO(value))
    return data.getvalue()


class RestoreTests(unittest.TestCase):
    def test_default_release_and_verify_only_do_not_forward_passwords(self):
        for verify_only in [False, True]:
            with self.subTest(verify_only=verify_only), tempfile.TemporaryDirectory() as fixture:
                root = Path(fixture)
                script = root / 'signing/build-from-backup.py'
                script.parent.mkdir(parents=True)
                called = []
                apk_checks = []
                @contextmanager
                def restored(backup, password, gpg):
                    self.assertEqual(password, 'synthetic-only')
                    with tempfile.TemporaryDirectory() as temporary:
                        config = Path(temporary) / 'keystore.properties'
                        config.write_text('synthetic=true', encoding='utf-8')
                        yield config
                def child(command, **kwargs):
                    self.assertNotIn('RADIO_TEST_ARCHIVE_PASSWORD', kwargs['env'])
                    self.assertNotIn('RADIO_SIGNING_BACKUP_PASSWORD', kwargs['env'])
                    self.assertNotIn('synthetic-only', str(command))
                    self.assertTrue(Path(kwargs['env']['RADIO_SIGNING_PROPERTIES']).is_file())
                    called.append(command)
                    return subprocess.CompletedProcess(command, 0)
                args = ['build-signed-release.py', '--password-env', 'RADIO_TEST_ARCHIVE_PASSWORD']
                if verify_only:
                    args.append('--verify-only')
                with patch.dict(module['main'].__globals__, {'__file__': str(script), 'restored_signing': restored, 'verify_apks': lambda *args: apk_checks.append(args)}), \
                     patch.dict(os.environ, {'RADIO_TEST_ARCHIVE_PASSWORD': 'synthetic-only', 'RADIO_SIGNING_BACKUP_PASSWORD': 'not-forwarded', 'SIGNING_GPG': 'synthetic-gpg'}), \
                     patch('sys.argv', args), patch('shutil.which', return_value='synthetic-shell'), \
                     patch('subprocess.run', side_effect=child):
                    module['main']()
                self.assertEqual(len(called), 1)
                self.assertEqual(len(apk_checks), 0 if verify_only else 1)
                if verify_only:
                    self.assertIn('--local-config', called[0])
                elif os.name == 'nt':
                    self.assertTrue(any('Build-Release.ps1' in value for value in called[0]))
                    self.assertFalse(any('Export' in value for value in called[0]))
                else:
                    for task in ['lintRelease', 'packageAndroidRelease', 'packageWearRelease']:
                        self.assertIn(task, called[0])

    def test_ci_archive_reader_rejects_duplicate_and_link_entries(self):
        verification = runpy.run_path(str(Path(__file__).with_name('verify-signing-backup.py')))
        reader = verification['read_backup']
        for value in [archive('solvex-release'), archive(link=True)]:
            with patch.dict(reader.__globals__, {'run': lambda *a, **kw: subprocess.CompletedProcess([], 0, value, b'')}):
                with self.assertRaises(RuntimeError):
                    reader(Path('synthetic.gpg'), 'synthetic', 'gpg', Path('synthetic-home'))

    def test_expected_archive_and_properties_preserve_unicode_and_escapes(self):
        key, values = module['decode_archive'](archive())
        self.assertEqual(key, b'synthetic')
        self.assertEqual(values['keyAlias'], 'synthetic')
        text = module['property_value'](' C:\\Prüfung\\Schlüssel=ä\n')
        reader = runpy.run_path(str(Path(__file__).with_name('verify-signing-backup.py')))['properties']
        self.assertEqual(reader('value=' + text)['value'], ' C:\\Prüfung\\Schlüssel=ä\n')

    def test_unexpected_path_and_duplicate_and_link_are_rejected(self):
        for data in [archive('../outside'), archive('solvex-release'), archive(link=True)]:
            with self.subTest(data=data[:4]), self.assertRaises(RuntimeError):
                module['decode_archive'](data)

    def test_foreign_certificate_and_corrupted_key_and_missing_password_rejected(self):
        for metadata in [{'certificateSha256': '0' * 64}, {'keystoreSha256': '0' * 64}, {'keyPassword': ''}]:
            with self.subTest(metadata=metadata), self.assertRaises(RuntimeError):
                module['decode_archive'](archive(metadata=metadata))

    def test_temporary_plaintext_removed_after_success_and_build_failure(self):
        for fail in [False, True]:
            path = None
            def command(args, **kwargs):
                return subprocess.CompletedProcess(args, 0, archive() if '--decrypt' in args else b'', b'')
            with self.subTest(fail=fail), patch('subprocess.run', side_effect=command), patch('subprocess.check_output', return_value='synthetic\\user\n'):
                try:
                    with module['restored_signing'](Path('synthetic.gpg'), 'synthetic', 'gpg') as config:
                        path = config.parent
                        self.assertTrue(config.is_file())
                        self.assertEqual((path / 'solvex-release').read_bytes(), b'synthetic')
                        if fail:
                            raise RuntimeError('synthetic build failure')
                except RuntimeError:
                    self.assertTrue(fail)
                self.assertIsNotNone(path)
                self.assertFalse(path.exists())

    def test_bad_password_does_not_create_plaintext(self):
        def command(args, **kwargs):
            return subprocess.CompletedProcess(args, 1 if '--decrypt' in args else 0, b'', b'synthetic')
        with patch('subprocess.run', side_effect=command), patch('subprocess.check_output', return_value='synthetic\\user\n'):
            with self.assertRaises(RuntimeError):
                with module['restored_signing'](Path('synthetic.gpg'), 'wrong', 'gpg'):
                    self.fail('Eine ungültige Entschlüsselung darf keine Signierdatei liefern.')


if __name__ == '__main__':
    unittest.main()
