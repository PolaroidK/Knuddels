'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { tempDir } = require('../../../tools/testing/paths.cjs');
const { migrateLocal } = require('../../tools/migrate-local.cjs');

test('Lokale Altdateien werden einmal übernommen und vorhandene Daten bleiben erhalten', t => {
  const root = tempDir('only-men', { t, prefix: 'lokale-uebernahme-' });
  const source = path.join(root, 'alt');
  const destination = path.join(root, 'neu');
  fs.mkdirSync(path.join(source, 'unterordner'), { recursive: true });
  fs.writeFileSync(path.join(source, 'unterordner', 'daten.txt'), 'synthetisch');
  assert.equal(migrateLocal(source, destination), true);
  assert.equal(fs.readFileSync(path.join(destination, 'unterordner', 'daten.txt'), 'utf8'), 'synthetisch');
  assert.equal(fs.readFileSync(path.join(source, 'unterordner', 'daten.txt'), 'utf8'), 'synthetisch');
  fs.writeFileSync(path.join(destination, 'unterordner', 'daten.txt'), 'neu');
  assert.equal(migrateLocal(source, destination), false);
  assert.equal(fs.readFileSync(path.join(destination, 'unterordner', 'daten.txt'), 'utf8'), 'neu');
});
