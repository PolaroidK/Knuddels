'use strict';
// Übernahme des bisherigen Profilordners %APPDATA%\mischwerk nach
// %APPDATA%\de.solvex.livestudio, ausschließlich mit Temp-Verzeichnissen.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { migrateUserData } = require('../../src/user-data-migration');

function workspace(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'livestudio-migration-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return { legacyPath: path.join(root, 'mischwerk'), targetPath: path.join(root, 'de.solvex.livestudio') };
}

function writeProfile(directory) {
  fs.mkdirSync(path.join(directory, 'profiles', 'default'), { recursive: true });
  fs.writeFileSync(path.join(directory, 'profiles.json'), '{"activeProfileId":"default"}');
  fs.writeFileSync(path.join(directory, 'profiles', 'default', 'settings.json'), '{"synthetisch":true}');
}

test('Bisheriges Profil wird vollständig übernommen und der alte Ordner entfernt', (t) => {
  const paths = workspace(t);
  writeProfile(paths.legacyPath);
  const result = migrateUserData(paths);
  assert.deepEqual(result, { path: paths.targetPath, migrated: true });
  assert.equal(fs.existsSync(paths.legacyPath), false);
  assert.equal(fs.readFileSync(path.join(paths.targetPath, 'profiles', 'default', 'settings.json'), 'utf8'), '{"synthetisch":true}');
  assert.equal(fs.readFileSync(path.join(paths.targetPath, 'profiles.json'), 'utf8'), '{"activeProfileId":"default"}');
});

test('Ein leerer neuer Ordner hindert die Übernahme nicht', (t) => {
  const paths = workspace(t);
  writeProfile(paths.legacyPath);
  fs.mkdirSync(paths.targetPath);
  assert.equal(migrateUserData(paths).migrated, true);
  assert.ok(fs.existsSync(path.join(paths.targetPath, 'profiles.json')));
  assert.equal(fs.existsSync(paths.legacyPath), false);
});

test('Ein belegter neuer Ort bleibt maßgeblich, der alte Ordner unberührt', (t) => {
  const paths = workspace(t);
  writeProfile(paths.legacyPath);
  fs.mkdirSync(paths.targetPath);
  fs.writeFileSync(path.join(paths.targetPath, 'profiles.json'), '{"neu":true}');
  const result = migrateUserData(paths);
  assert.equal(result.path, paths.targetPath);
  assert.equal(result.migrated, false);
  assert.equal(fs.readFileSync(path.join(paths.targetPath, 'profiles.json'), 'utf8'), '{"neu":true}');
  assert.ok(fs.existsSync(path.join(paths.legacyPath, 'profiles', 'default', 'settings.json')));
});

test('Ohne bisheriges Profil gilt der neue Ort ohne Anlegen von Ordnern', (t) => {
  const paths = workspace(t);
  assert.deepEqual(migrateUserData(paths), { path: paths.targetPath, migrated: false });
  assert.equal(fs.existsSync(paths.targetPath), false);
});

test('Scheitert das Umbenennen, bleibt der bisherige Ort für diesen Start erhalten', (t) => {
  const paths = workspace(t);
  writeProfile(paths.legacyPath);
  const locked = Object.assign(Object.create(fs), {
    renameSync() { throw Object.assign(new Error('gesperrt'), { code: 'EPERM' }); },
  });
  const result = migrateUserData({ ...paths, fileSystem: locked });
  assert.equal(result.path, paths.legacyPath);
  assert.equal(result.migrated, false);
  assert.ok(fs.existsSync(path.join(paths.legacyPath, 'profiles.json')));
  assert.equal(fs.existsSync(paths.targetPath), false);
});

test('Hat eine gleichzeitige Instanz schon übernommen, gilt der neue Ort', (t) => {
  const paths = workspace(t);
  writeProfile(paths.legacyPath);
  const racing = Object.assign(Object.create(fs), {
    renameSync(from, to) { fs.renameSync(from, to); throw Object.assign(new Error('weg'), { code: 'ENOENT' }); },
  });
  assert.equal(migrateUserData({ ...paths, fileSystem: racing }).path, paths.targetPath);
});
