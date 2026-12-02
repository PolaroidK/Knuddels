// Stufe 1: knapper Build-/dist-Vertrag an einer isolierten Monorepo-Fixture unter build/hall-of-games/test-temp/.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { areaPaths, tempDir } = require('../../../../tools/testing/paths.cjs');

const { areaRoot: repository, repositoryRoot } = areaPaths('hall-of-games');
const config = { workerUrl: 'https://isolated-build-test.workers.dev', submitToken: 'isolated-build-test-'.repeat(3), pollToken: 'poll-test-'.repeat(5) };
const receiverFile = 'server/core/HogBugReportDelivery.js';

function write(root, file, content) {
  const target = path.join(root, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}

function files(root) {
  return fs.readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(root, entry.name);
    return entry.isDirectory() ? files(file).map((name) => entry.name + '/' + name) : [entry.name];
  }).sort();
}

function digest(root) {
  const hash = crypto.createHash('sha256');
  files(root).forEach((file) => hash.update(file).update(fs.readFileSync(path.join(root, file))));
  return hash.digest('hex');
}

// Jede Fixture bildet ein eigenes Monorepo nach: Bereichswurzel project/hall-of-games, Ausgaben unter build/hall-of-games.
function fixtureBuild(root) { return path.resolve(root, '../../build/hall-of-games'); }

function fixture(t) {
  const repositoryFixture = tempDir('hall-of-games', { t, prefix: 'build-' });
  const root = path.join(repositoryFixture, 'project', 'hall-of-games');
  ['buildDist.js', 'cacheRevisions.js', 'buildPlayerNews.js', 'bugReceiverConfig.js', 'distInspection.js', 'buildReleaseMetadata.js'].forEach((file) => {
    write(root, 'project/tools/' + file, fs.readFileSync(path.join(repository, 'project/tools', file)));
  });
  // Der Build bildet seine Ablageorte über den gemeinsamen Pfadhelfer relativ zum Fixture-Stamm.
  write(repositoryFixture, 'project/tools/testing/paths.cjs', fs.readFileSync(path.join(repositoryRoot, 'project/tools/testing/paths.cjs')));
  write(root, 'project/package.json', JSON.stringify({ version: '1.0.0', buildNumber: 1 }));
  write(root, 'project/src/backend/core/HogNamespace.js', "var HOG = { version: '1.0', buildNumber: 1 };\n");
  write(root, 'project/config/game-packages.js', 'module.exports = { sample: {} };');
  write(root, 'project/src/backend/main.js', 'var App = {};\n');
  write(root, 'project/src/backend/app.config', 'appName = HOG\nappVersion = 1.0\nautoUpdate = false\n// Eigene Buildnummer: 1 (Test)\n');
  write(root, 'project/src/backend/core/HogAssetRevision.js', 'var HOG_ASSET_REVISION = "development";\n');
  write(root, 'project/src/backend/core/HogBugReportDelivery.js', '// Isolierte Testquelle, keine Plattformzugriffe.\n');
  write(root, 'project/src/client/games/sample/index.html', '<script src="app/sample.js"></script>\n');
  write(root, 'project/src/client/games/sample/app/sample.js', 'var sample = 1;\n');
  write(fixtureBuild(root), 'dist/letzter-Stand.txt', 'Diesen Stand bei Fehler erhalten.\n');
  return root;
}

function build(root, values = {}, args = []) {
  const env = { ...process.env, CI: 'true', USERPROFILE: path.join(root, 'leeres-Profil') };
  delete env.HOG_BUG_RECEIVER_CONFIG;
  delete env.HOG_BUG_RECEIVER_JSON;
  const result = spawnSync(process.execPath, ['project/tools/buildDist.js', ...args], {
    cwd: root, env: { ...env, ...values }, encoding: 'utf8'
  });
  const output = result.stdout + result.stderr;
  assert.ok(!output.includes(config.submitToken) && !output.includes(config.pollToken), 'Buildprotokoll enthält keinen Testschlüssel');
  return { status: result.status, output };
}

function validBuild(root, args = []) {
  const result = build(root, { HOG_BUG_RECEIVER_JSON: JSON.stringify(config) }, args);
  assert.equal(result.status, 0, result.output);
  return result;
}

test('isolierter Build erzeugt Manifest und liefert den Empfängerschlüssel nur in der Empfängerdatei aus; Abweichungen erkennt der Vergleich', (t) => {
  const root = fixture(t);
  validBuild(root);
  const dist = path.join(fixtureBuild(root), 'dist');
  const manifest = fs.readFileSync(path.join(fixtureBuild(root), 'ftp-manifest.txt'), 'utf8');
  assert.equal(manifest, files(dist).join('\n') + '\n');
  assert.ok(!manifest.includes('\\') &&!manifest.includes(config.submitToken));
  const holders = files(dist).filter(file => fs.readFileSync(path.join(dist, file), 'utf8').includes(config.submitToken));
  assert.deepEqual(holders, [receiverFile]);
  assert.ok(files(dist).every(file => !fs.readFileSync(path.join(dist, file), 'utf8').includes(config.pollToken)));
  validBuild(root, ['--check']);
  write(dist, 'www/zusatz.json', 'geändert');
  const modified = digest(dist), result = build(root, { HOG_BUG_RECEIVER_JSON: JSON.stringify(config) }, ['--check']);
  assert.equal(result.status, 1); assert.match(result.output, /weicht vom frischen Build ab/);
  assert.equal(digest(dist), modified);
});

test('abgelehnte Eingaben erhalten den letzten FTP-Stand bytegleich', (t) => {
  const root = fixture(t);
  validBuild(root);
  const dist = path.join(fixtureBuild(root), 'dist'), before = digest(dist), valid = { HOG_BUG_RECEIVER_JSON: JSON.stringify(config) };
  const cases = [
    ['Konfiguration fehlt', {}, null, /Konfiguration fehlt/],
    ['ungültiger Schlüssel', { HOG_BUG_RECEIVER_JSON: JSON.stringify({ ...config, submitToken: 'kurz' }) }, null, /ist ungültig/],
    ['Textdatei über 9.500 Zeichen', valid, ['project/src/backend/core/HogBugReportDelivery.js', '//' + 'x'.repeat(9400)], /weniger als 9500/],
    ['Source Map', valid, ['project/src/client/app/sample.js.map', '{}'], /Unerlaubter Inhalt|außerhalb der erlaubten/],
    ['Schlüssel an anderer Stelle', valid, ['project/src/client/app/fremd.js', '// ' + config.submitToken], /Unerlaubter Inhalt|außerhalb der erlaubten/],
    ['widersprüchliche Version', valid, ['project/package.json', JSON.stringify({ version: '1.1.0', buildNumber: 2 })], /./],
  ];
  for (const [label, values, change, message] of cases) {
    const previous = change && fs.existsSync(path.join(root, change[0])) ? fs.readFileSync(path.join(root, change[0])) : null;
    if (change) write(root, change[0], change[1]);
    const result = build(root, values);
    assert.equal(result.status, 1, label); assert.match(result.output, message, label);
    assert.equal(digest(dist), before, label);
    assert.ok(fs.readdirSync(fixtureBuild(root)).every(name => !/^hog-(?:dist|backup)-/.test(name)), label);
    if (change) { if (previous) fs.writeFileSync(path.join(root, change[0]), previous); else fs.rmSync(path.join(root, change[0])); }
  }
});

test('ein Fehler während der Dateisynchronisierung stellt den letzten FTP-Stand wieder her', (t) => {
  const root = fixture(t);
  validBuild(root);
  const before = digest(path.join(fixtureBuild(root), 'dist'));
  write(root, 'project/src/backend/main.js', 'var App = { changed: true };\n');
  const preload = path.join(root, '.local/fail-sync.cjs');
  write(root, '.local/fail-sync.cjs', [
    "const fs = require('fs'), path = require('path');",
    'const copy = fs.copyFileSync, root = process.cwd(); let writes = 0;',
    'fs.copyFileSync = function (from, to, ...args) {',
    "  if (String(from).startsWith(path.resolve(root, '../../build/hall-of-games') + path.sep + 'hog-dist-') && ++writes === 2) { throw new Error('Absichtlicher Synchronisierungsfehler'); }",
    '  return copy.call(this, from, to, ...args);',
    '};'
  ].join('\n'));
  const result = build(root, { HOG_BUG_RECEIVER_JSON: JSON.stringify(config), NODE_OPTIONS: '--require ' + JSON.stringify(preload) });
  assert.equal(result.status, 1);
  assert.match(result.output, /Absichtlicher Synchronisierungsfehler/);
  assert.equal(digest(path.join(fixtureBuild(root), 'dist')), before);
});
