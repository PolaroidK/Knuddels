const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { REPOSITORY_ROOT, areaPaths, removeBuildPath, tempDir } = require('./paths.cjs');

// Werkzeugtests schreiben nur unter build/tools/test-temp/.
function fakeRepository(t) {
  const root = tempDir('tools', { t, prefix: 'pfade-' });
  fs.mkdirSync(path.join(root, 'project', 'flach', 'project'), { recursive: true });
  fs.writeFileSync(path.join(root, 'project', 'flach', 'project', 'package.json'), '{}');
  fs.mkdirSync(path.join(root, 'project', 'tief', 'project', 'userapp'), { recursive: true });
  fs.writeFileSync(path.join(root, 'project', 'tief', 'project', 'userapp', 'package.json'), '{}');
  return root;
}

test('areaPaths findet das npm-Arbeitsverzeichnis auch eine Ebene tiefer und bildet build/<bereich>/', t => {
  const root = fakeRepository(t);
  assert.equal(areaPaths('flach', { root }).projectRoot, path.join(root, 'project', 'flach', 'project'));
  assert.equal(areaPaths('tief', { root }).projectRoot, path.join(root, 'project', 'tief', 'project', 'userapp'));
  assert.equal(areaPaths('flach', { root }).testTempRoot, path.join(root, 'build', 'flach', 'test-temp'));
  // Ausdrücklich gewähltes Paket (Arbeitsverzeichnis von npm run) muss im Bereich liegen und package.json haben.
  const web = path.join(root, 'project', 'flach', 'web');
  fs.mkdirSync(web);
  fs.writeFileSync(path.join(web, 'package.json'), '{}');
  assert.equal(areaPaths('flach', { root, projectRoot: web }).projectRoot, web);
  assert.throws(() => areaPaths('flach', { root, projectRoot: path.join(root, 'project', 'tief', 'project', 'userapp') }), /Kein npm-Paket des Bereichs/);
  assert.throws(() => areaPaths('fehlt', { root }), /Bereich fehlt/);
  assert.throws(() => areaPaths('../flach', { root }), /Ungültiger Bereichsname/);
});

test('tempDir legt einen eigenen Ordner unter build/<bereich>/test-temp an und räumt ihn nach dem Test auf', async t => {
  let directory;
  await t.test('innerer Test', t => { directory = tempDir('tools', { t, prefix: 'aufraeumen-' }); fs.writeFileSync(path.join(directory, 'datei.txt'), 'x'); });
  assert.ok(directory.startsWith(path.join(REPOSITORY_ROOT, 'build', 'tools', 'test-temp') + path.sep));
  assert.equal(fs.existsSync(directory), false);
});

test('removeBuildPath löscht eigene Ziele direkt und ignoriert bereits fehlende', t => {
  const root = fakeRepository(t), target = tempDir('flach', { root });
  fs.mkdirSync(path.join(target, 'unterordner'));
  fs.writeFileSync(path.join(target, 'unterordner', 'inhalt.txt'), 'entbehrlich');
  removeBuildPath('flach', path.join(target, 'unterordner', 'inhalt.txt'), { root });
  removeBuildPath('flach', target, { root });
  assert.equal(fs.existsSync(target), false);
  assert.doesNotThrow(() => removeBuildPath('flach', path.join(root, 'build', 'flach', 'nicht-vorhanden'), { root }));
});

test('removeBuildPath lehnt den Ausgabeort selbst, fremde Bereiche und Ziele außerhalb ab', t => {
  const root = fakeRepository(t);
  for (const target of [path.join(root, 'build', 'flach'), path.join(root, 'build', 'tief', 'x'), path.join(root, 'build', 'flach', '..', 'fremd'), __dirname]) {
    assert.throws(() => removeBuildPath('flach', target, { root }), /Ungültiger temporärer Buildpfad/);
  }
  assert.equal(fs.existsSync(__filename), true);
});

test('removeBuildPath folgt keinen Verknüpfungen in fremde Daten', t => {
  const root = fakeRepository(t), target = tempDir('flach', { root }), foreign = path.join(root, 'fremd');
  fs.mkdirSync(foreign);
  fs.writeFileSync(path.join(foreign, 'fremd.txt'), 'erhalten');
  try {
    fs.symlinkSync(foreign, path.join(target, 'verknuepft'), 'junction');
  } catch (error) {
    t.skip(`Verknüpfungen sind hier nicht anlegbar: ${error.code}`);
    return;
  }
  assert.throws(() => removeBuildPath('flach', target, { root }), /Verknüpfter Buildinhalt/);
  assert.throws(() => removeBuildPath('flach', path.join(target, 'verknuepft', 'fremd.txt'), { root }), /Verknüpfter Buildpfad/);
  assert.equal(fs.readFileSync(path.join(foreign, 'fremd.txt'), 'utf8'), 'erhalten');
  fs.unlinkSync(path.join(target, 'verknuepft'));
});
