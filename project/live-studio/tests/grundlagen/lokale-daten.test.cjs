'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { tempDir } = require('../../../tools/testing/paths.cjs');
const { migrateLocal } = require('../../scripts/migrate-local.cjs');

test('Lokale Altbestände werden einmalig verlegt und bei Konflikten erhalten', t => {
  const root = tempDir('live-studio', { t, prefix: 'lokale-uebernahme-' });
  const area = path.join(root, 'project', 'live-studio');
  fs.mkdirSync(path.join(area, '.build'), { recursive: true });
  fs.mkdirSync(path.join(area, 'build-local'), { recursive: true });
  fs.writeFileSync(path.join(area, '.build', 'cache.txt'), 'synthetisch');
  fs.writeFileSync(path.join(area, 'build-local', 'profil.txt'), 'synthetisch');
  migrateLocal(area, root);
  assert.equal(fs.readFileSync(path.join(root, '.local', 'live-studio', '.build', 'cache.txt'), 'utf8'), 'synthetisch');
  assert.equal(fs.readFileSync(path.join(root, '.local', 'live-studio', 'build-local', 'profil.txt'), 'utf8'), 'synthetisch');
  migrateLocal(area, root);
  fs.mkdirSync(path.join(area, 'build-local'));
  fs.writeFileSync(path.join(area, 'build-local', 'profil.txt'), 'neuer Altbestand');
  assert.throws(() => migrateLocal(area, root), /beiden Orten/);
  assert.equal(fs.readFileSync(path.join(area, 'build-local', 'profil.txt'), 'utf8'), 'neuer Altbestand');
  assert.equal(fs.readFileSync(path.join(root, '.local', 'live-studio', 'build-local', 'profil.txt'), 'utf8'), 'synthetisch');
});
