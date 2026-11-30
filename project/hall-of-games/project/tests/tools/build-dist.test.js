const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

const { recycleBuild } = require('../../tools/recycleBuild');
const { AREA_ROOT: repository, BUILD_ROOT: buildRoot } = require('../../tools/areaPaths');
fs.mkdirSync(buildRoot, { recursive: true });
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
  const repositoryFixture = fs.mkdtempSync(path.join(buildRoot, 'hog-build-test-'));
  const root = path.join(repositoryFixture, 'project', 'hall-of-games');
  t.after(() => recycleBuild(repositoryFixture));
  ['buildDist.js', 'cacheRevisions.js', 'buildPlayerNews.js', 'bugReceiverConfig.js', 'distInspection.js', 'buildReleaseMetadata.js', 'recycleBuild.js', 'areaPaths.js'].forEach((file) => {
    write(root, 'project/tools/' + file, fs.readFileSync(path.join(repository, 'project/tools', file)));
  });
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

function playerNewsFixture(root) {
  const story = { gameId: 'sample', date: '31.10.2026', badge: 'NEU', title: 'Sample ist da',
    items: [{ tag: 'GAME', tone: 'game', title: 'Neue Kartenrunde', text: 'Lege passende Karten und erreiche gemeinsam mit Freunden das Ziel.' }],
    newsletter: 'Lege passende Karten und plane deine Züge voraus. Erreiche gemeinsam mit Freunden das Ziel und entdecke eine abwechslungsreiche neue Kartenrunde.' };
  const news = { legacyPackages: [], releases: [story], updates: [] };
  write(root, 'project/config/player-news.js', 'module.exports = ' + JSON.stringify(news) + ';');
  ['backend/core/HogPlayerNews.js', 'client/app/menu-news-current.js'].forEach(file => {
    write(root, 'project/src/' + file, fs.readFileSync(path.join(repository, 'project/src', file)));
  });
  return news;
}

test('fehlende neue Spielankündigung stoppt den Build und erhält den letzten FTP-Stand bytegleich', t => {
  const root = fixture(t), news = playerNewsFixture(root);
  validBuild(root); const before = digest(path.join(fixtureBuild(root), 'dist'));
  news.releases = []; write(root, 'project/config/player-news.js', 'module.exports = ' + JSON.stringify(news) + ';');
  const result = build(root, { HOG_BUG_RECEIVER_JSON: JSON.stringify(config) });
  assert.equal(result.status, 1); assert.match(result.output, /Neues Spiel sample.*fehlt/);
  assert.equal(digest(path.join(fixtureBuild(root), 'dist')), before);
});

test('erzeugte News erneuern ausschließlich die gemeinsame Kennung und bleiben reproduzierbar', t => {
  const root = fixture(t), news = playerNewsFixture(root);
  const revisions = () => JSON.parse(fs.readFileSync(path.join(fixtureBuild(root), 'dist/server/core/HogAssetRevision.js'), 'utf8').match(/HOG_ASSET_REVISIONS = (.*);/)[1]);
  validBuild(root); const before = revisions();
  news.releases[0].items[0].text += ' Deine Freunde können direkt mitspielen.';
  write(root, 'project/config/player-news.js', 'module.exports = ' + JSON.stringify(news) + ';');
  validBuild(root); const after = revisions();
  assert.notEqual(after.default, before.default); assert.deepEqual(after.games, before.games);
  assert.match(fs.readFileSync(path.join(fixtureBuild(root), 'dist/www/app/menu-news-current.js'), 'utf8'), /Freunde können direkt mitspielen/);
  assert.match(fs.readFileSync(path.join(fixtureBuild(root), 'dist/server/core/HogPlayerNews.js'), 'utf8'), /Neue Kartenrunde/);
  validBuild(root, ['--check']);
});

test('fehlende, unlesbare und kaputte Konfiguration erhält den bisherigen FTP-Stand bytegleich', (t) => {
  const root = fixture(t), before = digest(path.join(fixtureBuild(root), 'dist'));
  write(root, '.local/kaputt.json', '{"submitToken":"' + config.submitToken + '"');
  for (const [values, message] of [
    [{}, /Konfiguration fehlt/],
    [{ HOG_BUG_RECEIVER_JSON: '' }, /HOG_BUG_RECEIVER_JSON fehlt/],
    [{ HOG_BUG_RECEIVER_CONFIG: '.local/fehlt.json' }, /kann nicht gelesen/],
    [{ HOG_BUG_RECEIVER_CONFIG: '.local/kaputt.json' }, /kein gültiges JSON/],
    [{ HOG_BUG_RECEIVER_JSON: JSON.stringify({ ...config, submitToken: 'kurz' }) }, /ist ungültig/]
  ]) {
    const result = build(root, values);
    assert.equal(result.status, 1);
    assert.match(result.output, message);
    assert.equal(digest(path.join(fixtureBuild(root), 'dist')), before);
    assert.ok(fs.readdirSync(fixtureBuild(root)).every(name => !/^hog-(?:dist|backup)-/.test(name)));
  }
});

test('isolierter Build und CI-Vergleich benötigen kein persönliches Profil und erzeugen ein FTP-Manifest', (t) => {
  const root = fixture(t);
  validBuild(root);
  const dist = path.join(fixtureBuild(root), 'dist');
  const manifest = fs.readFileSync(path.join(fixtureBuild(root), 'ftp-manifest.txt'), 'utf8');
  assert.equal(manifest, files(dist).join('\n') + '\n');
  assert.ok(!manifest.includes('\\') && !manifest.includes(config.submitToken));
  let occurrences = 0;
  for (const file of files(dist)) {
    const text = fs.readFileSync(path.join(dist, file), 'utf8');
    const count = text.split(config.submitToken).length - 1;
    occurrences += count;
    if (count) { assert.equal(file, receiverFile); }
    assert.ok(!text.includes(config.pollToken));
  }
  assert.equal(occurrences, 1);
  const before = digest(dist);
  validBuild(root, ['--check']);
  assert.equal(digest(dist), before);
  write(root, '.local/Empfänger mit Leerzeichen.json', JSON.stringify(config));
  assert.equal(build(root, { HOG_BUG_RECEIVER_CONFIG: '.local/Empfänger mit Leerzeichen.json' }, ['--check']).status, 0);
});

test('Dist-Vergleich prüft auch den injizierten Schlüssel und jede weitere Datei unverändert', (t) => {
  const root = fixture(t);
  validBuild(root);
  const dist = path.join(fixtureBuild(root), 'dist'), before = digest(dist);
  const changed = { ...config, submitToken: 'anderer-test-'.repeat(4) };
  const mismatch = build(root, { HOG_BUG_RECEIVER_JSON: JSON.stringify(changed) }, ['--check']);
  assert.equal(mismatch.status, 1);
  assert.match(mismatch.output, /weicht vom frischen Build ab/);
  assert.ok(!mismatch.output.includes(changed.submitToken));
  assert.equal(digest(dist), before);
  for (const file of ['main.js', 'www/zusatz.json']) {
    write(dist, file, 'geändert');
    const modified = digest(dist);
    const result = build(root, { HOG_BUG_RECEIVER_JSON: JSON.stringify(config) }, ['--check']);
    assert.equal(result.status, 1);
    assert.match(result.output, /weicht vom frischen Build ab/);
    assert.equal(digest(dist), modified);
    validBuild(root);
  }
});

test('CRLF und gemischte Zeilenenden erzeugen dieselben Cache-Kennungen und FTP-Bytes wie LF', (t) => {
  const root = fixture(t);
  write(root, 'project/src/client/games/sample/assets/binary.png', Buffer.from([137, 80, 78, 71, 0, 13, 10, 255]));
  validBuild(root);
  const before = digest(path.join(fixtureBuild(root), 'dist'));
  for (const file of files(path.join(root, 'project/src')).filter((file) => /\.(?:js|html|config)$/.test(file))) {
    const source = path.join(root, 'project/src', file);
    fs.writeFileSync(source, fs.readFileSync(source, 'utf8').replace(/\n/g, '\r\n'));
  }
  validBuild(root, ['--check']);
  validBuild(root);
  assert.equal(digest(path.join(fixtureBuild(root), 'dist')), before);
});

test('ein Fehler während der Dateisynchronisierung stellt den letzten FTP-Stand wieder her', (t) => {
  const root = fixture(t);
  validBuild(root);
  const before = digest(path.join(fixtureBuild(root), 'dist'));
  write(root, 'project/src/backend/main.js', 'var App = { changed: true };\n');
  write(root, 'project/src/client/games/sample/app/sample.js', 'var sample = 2;\n');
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

test('ersetzt bei UNKNOWN im Windows-Kopieraufruf vollständig vorbereitete Dateien atomar', (t) => {
  const root = fixture(t);
  validBuild(root);
  write(root, 'project/src/backend/main.js', 'var App = { changed: true };\n');
  const preload = path.join(root, '.local/unknown-copy.cjs');
  write(root, '.local/unknown-copy.cjs', [
    "const fs = require('fs'), path = require('path');",
    'const copy = fs.copyFileSync, root = process.cwd();',
    'fs.copyFileSync = function (from, to, ...args) {',
    "  if (String(from).startsWith(path.resolve(root, '../../build/hall-of-games') + path.sep + 'hog-dist-')) { const error = new Error('CopyFile nicht verfügbar'); error.code = 'UNKNOWN'; throw error; }",
    '  return copy.call(this, from, to, ...args);',
    '};'
  ].join('\n'));
  const result = build(root, { HOG_BUG_RECEIVER_JSON: JSON.stringify(config), NODE_OPTIONS: '--require ' + JSON.stringify(preload) });
  assert.equal(result.status, 0, result.output);
  assert.match(fs.readFileSync(path.join(fixtureBuild(root), 'dist/main.js'), 'utf8'), /changed: true/);
  assert.ok(files(path.join(fixtureBuild(root), 'dist')).every(file => !file.includes('.hog-copy-')));
  validBuild(root, ['--check']);
});

test('Größenprüfung umfasst den injizierten Header und schützt dist/ bei Fehlern', (t) => {
  const root = fixture(t), before = digest(path.join(fixtureBuild(root), 'dist'));
  write(root, 'project/src/backend/core/HogBugReportDelivery.js', '//' + 'x'.repeat(9400));
  const result = build(root, { HOG_BUG_RECEIVER_JSON: JSON.stringify(config) });
  assert.equal(result.status, 1);
  assert.match(result.output, /weniger als 9500/);
  assert.equal(digest(path.join(fixtureBuild(root), 'dist')), before);
});

test('liefert erforderliche Lizenzhinweise aus und verwirft fehlende oder übergroße Hinweise vor dem Sync', t => {
  const root = fixture(t), before = digest(path.join(fixtureBuild(root), 'dist'));
  write(root, 'project/src/client/assets/icons/example.png', Buffer.from([137, 80, 78, 71]));
  let result = build(root, { HOG_BUG_RECEIVER_JSON: JSON.stringify(config) });
  assert.equal(result.status, 1); assert.match(result.output, /Lizenzhinweise fehlen/);
  assert.equal(digest(path.join(fixtureBuild(root), 'dist')), before);
  const file = 'assets/licenses/THIRD_PARTY_NOTICES.txt';
  write(root, 'project/src/client/' + file, 'MIT-Prüfhinweis mit Umlauten: Grüße.\n');
  validBuild(root);
  assert.equal(fs.readFileSync(path.join(fixtureBuild(root), 'dist/www', file), 'utf8'), 'MIT-Prüfhinweis mit Umlauten: Grüße.\n');
  const valid = digest(path.join(fixtureBuild(root), 'dist'));
  write(root, 'project/src/client/' + file, 'x'.repeat(9500));
  result = build(root, { HOG_BUG_RECEIVER_JSON: JSON.stringify(config) });
  assert.equal(result.status, 1); assert.match(result.output, /weniger als 9500/);
  assert.equal(digest(path.join(fixtureBuild(root), 'dist')), valid);
});

test('Entwicklungsdateien und Empfängerschlüssel an anderer Stelle werden vor dem Sync abgelehnt', (t) => {
  const root = fixture(t), before = digest(path.join(fixtureBuild(root), 'dist'));
  for (const file of ['app/sample.js.map', 'tests/test.js', 'poller-config.json', 'assets/fremd.txt', 'app/fremd.js']) {
    const source = 'project/src/client/' + file;
    write(root, source, file.endsWith('fremd.js') ? '// ' + config.submitToken : '{}');
    const result = build(root, { HOG_BUG_RECEIVER_JSON: JSON.stringify(config) });
    assert.equal(result.status, 1);
    assert.match(result.output, /Unerlaubter Inhalt|außerhalb der erlaubten/);
    assert.equal(digest(path.join(fixtureBuild(root), 'dist')), before);
    fs.rmSync(path.join(root, source));
  }
});


test('fehlende oder widersprüchliche Versionen und Builds erhalten den letzten FTP-Stand', (t) => {
  const root = fixture(t); validBuild(root); const before = digest(path.join(fixtureBuild(root), 'dist'));
  for (const invalid of [{ version: '1.0.0', buildNumber: 0 }, { version: '1.1.0', buildNumber: 2 }]) {
    write(root, 'project/package.json', JSON.stringify(invalid));
    const result = build(root, { HOG_BUG_RECEIVER_JSON: JSON.stringify(config) });
    assert.equal(result.status, 1); assert.equal(digest(path.join(fixtureBuild(root), 'dist')), before);
  }
});
