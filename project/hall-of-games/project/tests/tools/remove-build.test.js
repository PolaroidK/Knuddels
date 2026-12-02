const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { removeBuild } = require('../../tools/removeBuild');
const { BUILD_ROOT } = require('../../tools/areaPaths');

// Entbehrliche eigene Build-Dateien werden direkt gelöscht; die Pfadprüfungen bleiben verbindlich.
function fixture(t) {
  const temporary = path.join(BUILD_ROOT, 'test-temp');
  fs.mkdirSync(temporary, { recursive: true });
  const target = fs.mkdtempSync(path.join(temporary, 'hog-remove-test-'));
  fs.mkdirSync(path.join(target, 'unterordner'));
  fs.writeFileSync(path.join(target, 'unterordner', 'inhalt.txt'), 'entbehrlich');
  t.after(() => fs.rmSync(target, { recursive: true, force: true }));
  return target;
}

test('löscht eigene Build-Verzeichnisse und Dateien direkt', t => {
  const target = fixture(t), file = path.join(target, 'einzeln.txt');
  fs.writeFileSync(file, 'entbehrlich');
  removeBuild(file);
  assert.equal(fs.existsSync(file), false);
  removeBuild(target);
  assert.equal(fs.existsSync(target), false);
});

test('ignoriert bereits fehlende Ziele unter dem eigenen Ausgabeort', () => {
  assert.doesNotThrow(() => removeBuild(path.join(BUILD_ROOT, 'test-temp', 'nicht-vorhanden')));
});

test('lehnt den Ausgabeort selbst und Ziele außerhalb davon ab', () => {
  assert.throws(() => removeBuild(BUILD_ROOT), /Ungültiger temporärer Buildpfad/);
  assert.throws(() => removeBuild(__dirname), /Ungültiger temporärer Buildpfad/);
  assert.throws(() => removeBuild(path.join(BUILD_ROOT, '..', 'fremd')), /Ungültiger temporärer Buildpfad/);
  assert.equal(fs.existsSync(__filename), true);
});

test('folgt keinen Verknüpfungen in fremde Daten', t => {
  const target = fixture(t), foreign = fs.mkdtempSync(path.join(BUILD_ROOT, 'test-temp', 'hog-foreign-'));
  t.after(() => fs.rmSync(foreign, { recursive: true, force: true }));
  fs.writeFileSync(path.join(foreign, 'fremd.txt'), 'erhalten');
  try {
    fs.symlinkSync(foreign, path.join(target, 'verknuepft'), 'junction');
  } catch (error) {
    t.skip('Verknüpfungen sind hier nicht anlegbar: ' + error.code);
    return;
  }
  assert.throws(() => removeBuild(target), /Verknüpfter Buildinhalt wird nicht bereinigt/);
  assert.throws(() => removeBuild(path.join(target, 'verknuepft', 'fremd.txt')), /Verknüpfter Buildpfad wird nicht bereinigt/);
  assert.equal(fs.readFileSync(path.join(foreign, 'fremd.txt'), 'utf8'), 'erhalten');
  fs.unlinkSync(path.join(target, 'verknuepft'));
});
