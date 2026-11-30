'use strict';

const assert = require('assert');
const fs = require('fs');
const { buildRoot } = require('../../tools/project-layout');
const { recycleBuild } = require('../../tools/recycle-build');
fs.mkdirSync(buildRoot, { recursive: true });
const path = require('path');
const { synchronize } = require('../../tools/sync-upload');
const verifyBuild = require('../../tools/verify-build');

const temporaryRoot = fs.mkdtempSync(path.join(buildRoot, 'michasecke-build-'));
const sourceRoot = path.join(temporaryRoot, 'project');
const target = path.join(temporaryRoot, 'dist');

function createSource() {
  const backend = path.join(sourceRoot, 'src', 'backend');
  const directories = ['composition', 'controllers', 'domain', 'infrastructure', 'projections', 'repositories', 'transport'];
  directories.forEach(name => fs.mkdirSync(path.join(backend, name), { recursive: true }));
  fs.mkdirSync(path.join(backend, 'application', 'use-cases'), { recursive: true });
  fs.mkdirSync(path.join(backend, 'application', 'services'), { recursive: true });
  fs.mkdirSync(path.join(sourceRoot, 'src', 'client'), { recursive: true });
  fs.mkdirSync(path.join(sourceRoot, 'config'), { recursive: true });
  fs.writeFileSync(path.join(sourceRoot, 'config', 'app.config'), 'appVersion=1.0\nautoUpdate=false\n// Eigene Buildnummer: 1 (Test)' );
  fs.writeFileSync(path.join(backend, 'config.js'), "var config = { version: '1.0', buildNumber: 1 };");
  fs.writeFileSync(path.join(sourceRoot, 'package.json'), JSON.stringify({ version: '1.0.0', buildNumber: 1 }));
  fs.writeFileSync(path.join(backend, 'main.js'), 'var App = {};');
  fs.writeFileSync(path.join(backend, 'composition', 'foundation-module-manifest.js'), 'App.foundationModulePaths=[];');
  fs.writeFileSync(path.join(backend, 'composition', 'application-module-manifest.js'), 'App.applicationModulePaths=[];');
  fs.writeFileSync(path.join(backend, 'domain', 'feature.js'), 'App.feature = true;');
  fs.writeFileSync(path.join(sourceRoot, 'src', 'client', 'index.html'), '<!doctype html>');
}

const rename = fs.renameSync;
try {
  createSource();
  fs.renameSync = (from, to) => {
    // Simulate a separate mount for every location outside the target's parent.
    if (!from.startsWith(temporaryRoot + path.sep) || !to.startsWith(temporaryRoot + path.sep)) {
      const error = new Error('EXDEV'); error.code = 'EXDEV'; throw error;
    }
    return rename(from, to);
  };
  fs.mkdirSync(target, { recursive: true });
  fs.writeFileSync(path.join(target, 'last-success.txt'), 'unverändert');
  assert.throws(() => synchronize({
    sourceRoot,
    target,
    verifier: () => { throw new Error('bewusster Prüffehler'); }
  }), /bewusster Prüffehler/);
  assert.strictEqual(fs.readFileSync(path.join(target, 'last-success.txt'), 'utf8'), 'unverändert');

  const stat = fs.statSync;
  fs.statSync = file => {
    const result = stat(file);
    if (path.resolve(file) === sourceRoot) Object.defineProperty(result, 'dev', { value: result.dev + 1 });
    return result;
  };
  try {
    assert.throws(() => synchronize({ sourceRoot, target, workRoot: sourceRoot }), /anderen Dateisystem/);
    assert.strictEqual(fs.readFileSync(path.join(target, 'last-success.txt'), 'utf8'), 'unverändert');
  } finally { fs.statSync = stat; }

  const mountRename = fs.renameSync;
  fs.renameSync = (from, to) => {
    if (path.basename(from) === 'candidate') throw new Error('bewusster Austauschfehler');
    return mountRename(from, to);
  };
  try {
    assert.throws(() => synchronize({ sourceRoot, target }), /bewusster Austauschfehler/);
    assert.strictEqual(fs.readFileSync(path.join(target, 'last-success.txt'), 'utf8'), 'unverändert');
  } finally { fs.renameSync = mountRename; }

  synchronize({ sourceRoot, target });
  assert.strictEqual(fs.existsSync(path.join(target, 'last-success.txt')), false);
  assert.strictEqual(fs.readFileSync(path.join(target, 'server', 'domain', 'feature.js'), 'utf8'), 'App.feature = true;');
  assert.strictEqual(verifyBuild(target), 7);
  const baseline = require('../../tools/check-dist').manifest(target);
  const packageFile = path.join(sourceRoot, 'package.json');
  for (const invalid of [{ version: '1.0.0', buildNumber: 0 }, { version: '1.1.0', buildNumber: 2 }]) {
    fs.writeFileSync(packageFile, JSON.stringify(invalid));
    assert.throws(() => synchronize({ sourceRoot, target }));
    assert.deepStrictEqual(require('../../tools/check-dist').manifest(target), baseline, 'Fehlende oder abweichende Version muss den letzten Stand erhalten.');
  }
  fs.writeFileSync(packageFile, JSON.stringify({ version: '1.0.0', buildNumber: 1 }));
  fs.writeFileSync(path.join(sourceRoot, 'src/backend/domain/feature.js'), 'x'.repeat(9501));
  assert.throws(() => synchronize({ sourceRoot, target }), /9.500/);
  assert.deepStrictEqual(require('../../tools/check-dist').manifest(target), baseline);
  assert.deepStrictEqual(fs.readdirSync(temporaryRoot).sort(), ['dist', 'project']);
} finally {
  fs.renameSync = rename;
  recycleBuild(temporaryRoot);
}
