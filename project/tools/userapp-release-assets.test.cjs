'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { inventory } = require('./userapp-inventory.cjs');
const { createZip, readZip, verifyAssets, writeAssets } = require('./userapp-release-assets.cjs');

function sampleUpload(root) {
  const upload = path.join(root, 'upload');
  fs.mkdirSync(path.join(upload, 'server', 'spiele'), { recursive: true });
  fs.mkdirSync(path.join(upload, 'www'), { recursive: true });
  fs.writeFileSync(path.join(upload, 'main.js'), 'synthetischer Einstieg\n');
  fs.writeFileSync(path.join(upload, 'server', 'spiele', 'würfel.js'), 'Umlaute im Pfad');
  fs.writeFileSync(path.join(upload, 'www', 'leer.txt'), '');
  fs.writeFileSync(path.join(upload, 'www', 'bild.bin'), Buffer.from(Array.from({ length: 4096 }, (_, i) => (i * 7) & 0xFF)));
  return upload;
}

test('ZIP und Freigabe beschreiben denselben Uploadstand', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'userapp-assets-'));
  try {
    const upload = sampleUpload(root), output = path.join(root, 'release');
    const result = writeAssets('only-men', upload, { appName: 'OnlyMen', appVersion: '1.0', buildNumber: 1 }, output);
    assert.equal(path.basename(result.zipFile), 'only-men-userapp.zip');
    assert.equal(path.basename(result.manifestFile), 'only-men-freigabe.json');
    const manifest = JSON.parse(fs.readFileSync(result.manifestFile, 'utf8'));
    assert.deepEqual(Object.keys(manifest), ['schemaVersion', 'appName', 'appVersion', 'buildNumber', 'releaseId', 'files']);
    assert.equal(manifest.schemaVersion, 1);
    assert.deepEqual(manifest.files, inventory(upload));
    assert.deepEqual(readZip(fs.readFileSync(result.zipFile)), manifest.files);
    assert.equal(verifyAssets(result.zipFile, result.manifestFile).fileCount, 4);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('Das ZIP ist reproduzierbar und für gängige Werkzeuge lesbar', { skip: process.platform !== 'win32' && !fs.existsSync('/usr/bin/unzip') }, () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'userapp-assets-'));
  try {
    const upload = sampleUpload(root), files = inventory(upload);
    const first = createZip(upload, files), second = createZip(upload, files);
    assert.ok(first.equals(second), 'Gleicher Stand ergibt byteweise dasselbe ZIP.');
    const zip = path.join(root, 'probe.zip'), target = path.join(root, 'entpackt');
    fs.writeFileSync(zip, first);
    if (process.platform === 'win32') {
      // bsdtar von Windows liest ZIP-Archive.
      fs.mkdirSync(target);
      execFileSync(path.join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-xf', zip, '-C', target]);
    } else {
      execFileSync('/usr/bin/unzip', ['-q', zip, '-d', target]);
    }
    assert.deepEqual(inventory(target), files);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('Abweichender ZIP-Inhalt wird abgelehnt', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'userapp-assets-'));
  try {
    const upload = sampleUpload(root), output = path.join(root, 'release');
    const result = writeAssets('mischwerk', upload, { appName: 'MischWerk', appVersion: '0.1.473', buildNumber: 473 }, output);
    const manifest = JSON.parse(fs.readFileSync(result.manifestFile, 'utf8'));
    manifest.files[0].sha256 = '0'.repeat(64);
    fs.writeFileSync(result.manifestFile, JSON.stringify(manifest, null, 2) + '\n');
    assert.throws(() => verifyAssets(result.zipFile, result.manifestFile), /stimmen nicht überein/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
