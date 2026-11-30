'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { recyclePath } = require('../emulator/project/Emulator/runtime/recycle');
const { inventory, createManifest } = require('./userapp-inventory.cjs');

test('Inventar enthält alle Dateien mit Pfad, Größe und tatsächlichem SHA-256', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'userapp-inventory-'));
  try {
    fs.mkdirSync(path.join(root, 'server'));
    fs.writeFileSync(path.join(root, 'main.js'), 'Beispiel\n');
    fs.writeFileSync(path.join(root, 'server', 'app.js'), 'synthetisch');
    const manifest = createManifest(root, { appName: 'OnlyMen', appVersion: '1.0', buildNumber: 1, releaseId: 'prüfung' });
    assert.equal(manifest.schemaVersion, 1);
    assert.deepEqual(manifest.files.map(file => file.path), ['main.js', 'server/app.js']);
    assert.equal(manifest.files[0].size, Buffer.byteLength('Beispiel\n'));
    assert.equal(manifest.files[0].sha256, crypto.createHash('sha256').update('Beispiel\n').digest('hex'));
    fs.writeFileSync(path.join(root, 'main.js'), 'Veränderung');
    assert.notEqual(inventory(root)[0].sha256, manifest.files[0].sha256);
  } finally { recyclePath(root); }
});

test('Leere Stände und ungültige Freigabemetadaten werden zurückgewiesen', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'userapp-inventory-'));
  try {
    assert.throws(() => inventory(root), /leer/);
    fs.writeFileSync(path.join(root, 'main.js'), 'test');
    for (const metadata of [
      { appName: 'Fremd', appVersion: '1.0', buildNumber: 1 },
      { appName: 'OnlyMen', appVersion: '1.0\n', buildNumber: 1 },
      { appName: 'OnlyMen', appVersion: '1.0', buildNumber: 0 },
      { appName: 'OnlyMen', appVersion: '1.0', buildNumber: 1, releaseId: '' }
    ]) assert.throws(() => createManifest(root, metadata));
  } finally { recyclePath(root); }
});
