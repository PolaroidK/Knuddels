// Stufe 1: atomarer Build an einer isolierten Quellfixture unter build/michasecke/test-temp/.
// Ein fehlgeschlagener Build darf den letzten erfolgreichen FTP-Kandidaten weder verändern noch leeren.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { tempDir } = require('../../../tools/testing/paths.cjs');
const { synchronize } = require('../../tools/sync-upload');
const verifyBuild = require('../../tools/verify-build');
const { distManifest: manifest } = require('../../../tools/userapp-dist.cjs');

function write(root, file, content) {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), content);
}

function createSource(sourceRoot) {
  const backend = path.join(sourceRoot, 'src', 'backend');
  for (const name of ['composition', 'controllers', 'domain', 'infrastructure', 'projections', 'repositories', 'transport',
    'application/use-cases', 'application/services']) fs.mkdirSync(path.join(backend, name), { recursive: true });
  write(sourceRoot, 'config/app.config', 'appVersion=1.0\nautoUpdate=false\n// Eigene Buildnummer: 1 (Test)');
  write(sourceRoot, 'package.json', JSON.stringify({ version: '1.0', buildNumber: 1 }));
  write(backend, 'config.js', "var config = { version: '1.0', buildNumber: 1 };");
  write(backend, 'main.js', 'var App = {};');
  write(backend, 'composition/foundation-module-manifest.js', 'App.foundationModulePaths=[];');
  write(backend, 'composition/application-module-manifest.js', 'App.applicationModulePaths=[];');
  write(backend, 'domain/feature.js', 'App.feature = true;');
  write(sourceRoot, 'src/client/index.html', '<!doctype html>');
}

test('Build ersetzt den FTP-Kandidaten nur nach vollständiger Prüfung und erhält ihn bei jedem Fehler', t => {
  const temporaryRoot = tempDir('michasecke', { t, prefix: 'build-' });
  const sourceRoot = path.join(temporaryRoot, 'project'), target = path.join(temporaryRoot, 'dist');
  const keep = path.join(target, 'last-success.txt');
  createSource(sourceRoot);
  fs.mkdirSync(target);
  fs.writeFileSync(keep, 'unverändert');
  const rename = fs.renameSync, stat = fs.statSync;
  t.after(() => { fs.renameSync = rename; fs.statSync = stat; });

  // Jeder Ort außerhalb des Zielordners gilt als eigenes Dateisystem; der Austausch bleibt dennoch atomar.
  fs.renameSync = (from, to) => {
    if (!from.startsWith(temporaryRoot + path.sep) || !to.startsWith(temporaryRoot + path.sep)) throw Object.assign(new Error('EXDEV'), { code: 'EXDEV' });
    return rename(from, to);
  };
  const simulatedRename = fs.renameSync;
  const failures = [
    ['Prüffehler', () => synchronize({ sourceRoot, target, verifier: () => { throw new Error('bewusster Prüffehler'); } }), /bewusster Prüffehler/],
    ['anderes Dateisystem', () => {
      fs.statSync = file => {
        const result = stat(file);
        if (path.resolve(file) === sourceRoot) Object.defineProperty(result, 'dev', { value: result.dev + 1 });
        return result;
      };
      try { synchronize({ sourceRoot, target, workRoot: sourceRoot }); } finally { fs.statSync = stat; }
    }, /anderen Dateisystem/],
    ['Austauschfehler', () => {
      fs.renameSync = (from, to) => { if (path.basename(from) === 'candidate') throw new Error('bewusster Austauschfehler'); return simulatedRename(from, to); };
      try { synchronize({ sourceRoot, target }); } finally { fs.renameSync = simulatedRename; }
    }, /bewusster Austauschfehler/],
  ];
  for (const [label, run, error] of failures) {
    assert.throws(run, error, label);
    assert.equal(fs.readFileSync(keep, 'utf8'), 'unverändert', label);
  }

  synchronize({ sourceRoot, target });
  assert.equal(fs.existsSync(keep), false);
  assert.equal(fs.readFileSync(path.join(target, 'server', 'domain', 'feature.js'), 'utf8'), 'App.feature = true;');
  assert.equal(verifyBuild(target), 7);
  const baseline = manifest(target);
  const invalid = [
    ['Buildnummer 0', () => write(sourceRoot, 'package.json', JSON.stringify({ version: '1.0', buildNumber: 0 })), undefined],
    ['abweichende Version', () => write(sourceRoot, 'package.json', JSON.stringify({ version: '1.1', buildNumber: 2 })), undefined],
    ['Datei über 9.500 Zeichen', () => {
      write(sourceRoot, 'package.json', JSON.stringify({ version: '1.0', buildNumber: 1 }));
      write(sourceRoot, 'src/backend/domain/feature.js', 'x'.repeat(9501));
    }, /9.500/],
  ];
  for (const [label, prepare, error] of invalid) {
    prepare();
    assert.throws(() => synchronize({ sourceRoot, target }), error, label);
    assert.deepEqual(manifest(target), baseline, `${label}: Der letzte Stand muss erhalten bleiben.`);
  }
  assert.deepEqual(fs.readdirSync(temporaryRoot).sort(), ['dist', 'project'], 'Keine Arbeitsreste neben dem Ziel.');
});
