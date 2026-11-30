const { recycleBuild } = require('../../tools/recycleBuild');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const temporary = path.join(require('../../tools/areaPaths').BUILD_ROOT, 'test-temp');
fs.mkdirSync(temporary, { recursive: true });
const { spawnSync } = require('node:child_process');
const { discoverTests } = require('../../tools/runTests');

const omitted = ['hog-asset-revisions', 'hog-game-access-overlay', 'hog-game-access', 'hog-game-registry-presence', 'hog-leaderboard-player-lookup', 'hog-news-command', 'hog-update-announcement'];

function write(root, file, text) {
  const target = path.join(root, file);
  fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, text);
}

function fixture(t) {
  const folder = fs.mkdtempSync(path.join(temporary, 'hog-test-selection-'));
  // Bereichswurzel mit Leerzeichen im Pfad; die Testausgaben landen unter <Fixture>/build/hall-of-games.
  const root = path.join(folder, 'Projekt mit Leerzeichen', 'project', 'hall-of-games');
  t.after(() => recycleBuild(folder));
  write(root, 'project/tools/runTests.js', fs.readFileSync(path.resolve(__dirname, '../../tools/runTests.js')));
  write(root, 'project/tools/areaPaths.js', fs.readFileSync(path.resolve(__dirname, '../../tools/areaPaths.js')));
  for (const name of omitted) {
    write(root, 'project/tests/backend/' + name + '.test.js', "require('node:test')('AUSGEFÜHRT: " + name + "', () => {});\n");
  }
  write(root, 'project/tests/backend/pool-acceptance.test.js', "require('node:test')('NUR-ABNAHME', () => {});\n");
  write(root, 'project/tests/client/client.test.js', "require('node:test')('CLIENT', () => {});\n");
  write(root, 'project/tests/games/example/nested/rules.test.js', "require('node:test')('SPIEL', () => {});\n");
  return root;
}

function run(root, args = []) {
  const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
  const result = spawnSync(process.execPath, ['project/tools/runTests.js', ...args], { cwd: root, env, encoding: 'utf8' });
  return { status: result.status, output: result.stdout + result.stderr };
}

test('entdeckt alle sieben Backend-Dateien sowie neue und verschachtelte Tests automatisch', (t) => {
  const root = fixture(t), first = discoverTests(root);
  omitted.forEach((name) => assert.ok(first.includes('project/tests/backend/' + name + '.test.js')));
  assert.ok(first.includes('project/tests/games/example/nested/rules.test.js'));
  assert.deepEqual(first, first.slice().sort());
  assert.equal(first.length, new Set(first).size);
  write(root, 'project/tests/tools/new-unit.test.js', '// Neuer automatisch erkannter Test.');
  assert.equal(discoverTests(root).length, first.length + 1);
  assert.ok(!first.some((file) => file.endsWith('pool-acceptance.test.js')));
  assert.deepEqual(discoverTests(root, true), ['project/tests/backend/pool-acceptance.test.js']);
});

test('führt die sieben Dateien wirklich aus und hält den Abnahmelauf getrennt', (t) => {
  const root = fixture(t), regular = run(root);
  assert.equal(regular.status, 0, regular.output);
  omitted.forEach((name) => assert.ok(regular.output.includes('AUSGEFÜHRT: ' + name), name));
  assert.match(regular.output, /CLIENT/); assert.match(regular.output, /SPIEL/);
  assert.doesNotMatch(regular.output, /NUR-ABNAHME/);
  const acceptance = run(root, ['--acceptance']);
  assert.equal(acceptance.status, 0, acceptance.output);
  assert.match(acceptance.output, /NUR-ABNAHME/); assert.doesNotMatch(acceptance.output, /AUSGEFÜHRT:/);
});

test('listet nachvollziehbar auf und meldet Testfehler und eine fehlende Abnahme als Fehler', (t) => {
  const root = fixture(t);
  assert.equal(run(root, ['--list']).output.trim(), discoverTests(root).join('\n'));
  write(root, 'project/tests/client/failed.test.js', "require('node:test')('Absichtlicher Fehler', () => { throw new Error('Testverletzung'); });\n");
  const failed = run(root);
  assert.equal(failed.status, 1); assert.match(failed.output, /Testverletzung/);
  fs.rmSync(path.join(root, 'project/tests/backend/pool-acceptance.test.js'));
  assert.throws(() => discoverTests(root), /Abnahmedatei fehlt/);
  assert.equal(run(root, ['--unknown']).status, 1);
});

test('enthält im echten Repository jeden vorhandenen Test genau in der vorgesehenen Suite', () => {
  const root = path.resolve(__dirname, '../../..'), regular = discoverTests(root), acceptance = discoverTests(root, true);
  omitted.forEach((name) => assert.ok(regular.includes('project/tests/backend/' + name + '.test.js'), name));
  assert.deepEqual(acceptance, ['project/tests/backend/pool-acceptance.test.js']);
  assert.ok(!regular.includes('project/tests/backend/hog-update-monitor.test.js'));
  assert.ok(!regular.some((file) => acceptance.includes(file)));
  assert.ok(regular.includes('project/tests/tools/hog-bug-poller.test.js'));
});
