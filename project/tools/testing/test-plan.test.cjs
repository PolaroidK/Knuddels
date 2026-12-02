const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { tempDir } = require('./paths.cjs');
const { matchesPattern, readPlan, discoverTests, selectUnits, changedFiles, checkTestLayout } = require('./test-plan.cjs');

const PASS = "require('node:test').test('besteht', () => {});\n";

// Umgestellter Beispielbereich project/probe/project mit allen vier Stufen und zwei Einheiten.
function fakeArea(t, { plan, scripts, extra = {} } = {}) {
  const root = tempDir('tools', { t, prefix: 'testplan-' });
  const project = path.join(root, 'project', 'probe', 'project');
  const base = 'node ../../tools/test-runner.mjs probe';
  const files = {
    'package.json': JSON.stringify({ scripts: scripts ?? { test: base, 'test:changed': `${base} --stufe funktionen --geaendert`, 'test:acceptance': `${base} --stufe abnahme` } }),
    'tests/testplan.json': JSON.stringify(plan ?? { einheiten: { billard: ['src/billard/**'], wuerfel: ['src/wuerfel/*.js', '/project/gemeinsam/**'] }, alle_bei: ['package.json'] }),
    'tests/grundlagen/speichern.test.js': PASS,
    'tests/grundtest/ablauf.test.cjs': PASS,
    'tests/funktionen/billard/billard-regeln.test.js': PASS,
    'tests/funktionen/wuerfel/wuerfel-regeln.test.mjs': "import { test } from 'node:test'; test('besteht', () => {});\n",
    'tests/abnahme/simulation.test.js': PASS,
    'tests/hilfen/app.cjs': 'module.exports = {};\n',
    ...extra,
  };
  for (const [file, content] of Object.entries(files)) {
    if (content === null) continue;
    fs.mkdirSync(path.dirname(path.join(project, file)), { recursive: true });
    fs.writeFileSync(path.join(project, file), content);
  }
  return { root, project };
}

test('Glob-Muster: ** über Ordner, * und ? innerhalb eines Pfadteils', () => {
  const cases = [['src/a/b/c.js', 'src/**', true], ['src/c.js', 'src/**/c.js', true], ['src/a/b/c.js', 'src/**/c.js', true],
    ['src/a/c.js', 'src/*.js', false], ['src/c.js', 'src/?.js', true], ['package.json', 'package.json', true], ['xpackage.json', 'package.json', false]];
  for (const [file, pattern, expected] of cases) assert.equal(matchesPattern(file, pattern), expected, `${pattern} gegen ${file}`);
});

test('Stufen werden als Ordner gefunden, Testhelfer nie', t => {
  const { project } = fakeArea(t);
  assert.deepEqual(discoverTests(project, ['grundlagen', 'grundtest']), ['tests/grundlagen/speichern.test.js', 'tests/grundtest/ablauf.test.cjs']);
  assert.deepEqual(discoverTests(project, ['funktionen']), ['tests/funktionen/billard/billard-regeln.test.js', 'tests/funktionen/wuerfel/wuerfel-regeln.test.mjs']);
  assert.deepEqual(discoverTests(project, ['funktionen'], ['wuerfel']), ['tests/funktionen/wuerfel/wuerfel-regeln.test.mjs']);
});

test('Auswahl nach Änderung: eigene Tests, Muster der Einheit, alle_bei, Testplan und Sonstiges', t => {
  const plan = readPlan(fakeArea(t).project), prefix = 'project/probe/project';
  const cases = [
    [['project/probe/project/tests/funktionen/billard/billard-regeln.test.js'], ['billard']],
    [['project/probe/project/src/billard/tisch/kugel.js'], ['billard']],
    [['project/probe/project/src/wuerfel/wurf.js', 'project/gemeinsam/x.js'], ['wuerfel']],
    [['project/probe/project/src/wuerfel/tief/wurf.js'], []],
    [['project/probe/project/package.json'], ['billard', 'wuerfel']],
    [['project/probe/project/tests/testplan.json'], ['billard', 'wuerfel']],
    [['project/probe/project/src/lobby.js', 'project/probe/project/tests/grundtest/ablauf.test.cjs', 'project/anderer/package.json'], []],
  ];
  for (const [changed, expected] of cases) assert.deepEqual(selectUnits(plan, changed, prefix), expected, changed.join(', '));
});

test('Testplan: unbekannte Einheit, Ordner ohne Eintrag und ungültige Muster sind Fehler', t => {
  const { project } = fakeArea(t, { plan: { einheiten: { billard: ['src/billard/**'], schach: ['src/schach/**'], wuerfel: ['..\\fremd'] }, sonst: [] } });
  assert.throws(() => readPlan(project), error => /unbekannter Schlüssel "sonst"/.test(error.message)
    && /Einheit "schach" hat keine Tests/.test(error.message) && /einheiten\.wuerfel muss eine Liste/.test(error.message));
  const missing = fakeArea(t, { plan: { einheiten: { billard: ['src/billard/**'] } } });
  assert.throws(() => readPlan(missing.project), /tests\/funktionen\/wuerfel: Einheit fehlt in testplan\.json/);
});

test('Strukturprüfung erzwingt Stufenordner, Grundtest, Testorte und einheitliche npm-Skripte', t => {
  assert.deepEqual(checkTestLayout('probe', { root: fakeArea(t).root }), []);
  const broken = fakeArea(t, {
    scripts: { test: 'node tools/runTests.js', 'test:changed': 'node ../../tools/test-runner.mjs probe --stufe funktionen --geaendert' },
    extra: { 'tests/grundtest/ablauf.test.cjs': null, 'tests/backend/alt.test.js': PASS, 'tests/hilfen/vergessen.test.js': PASS },
  });
  fs.rmSync(path.join(broken.project, 'tests', 'abnahme'), { recursive: true });
  const problems = checkTestLayout('probe', { root: broken.root, files: ['project/probe/project/src/verstreut.test.js'] }).join('\n');
  for (const expected of [/tests\/backend: erlaubt sind nur/, /tests\/grundtest\/ fehlt/, /hilfen\/vergessen\.test\.js: Testhelfer/,
    /src\/verstreut\.test\.js: Testdateien liegen/, /Skript "test" muss "node \.\.\/\.\.\/tools\/test-runner\.mjs probe" lauten/]) {
    assert.match(problems, expected);
  }
  assert.doesNotMatch(problems, /test:changed|test:acceptance/);
});

test('geänderte Dateien umfassen Commits seit dem Vergleichsstand sowie geänderte und neue Arbeitsdateien', t => {
  const root = tempDir('tools', { t, prefix: 'git-' });
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'core.autocrlf=false', ...args], { cwd: root, encoding: 'utf8' });
  git('init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(root, 'a.txt'), '1'); fs.writeFileSync(path.join(root, 'b.txt'), '1');
  git('add', '.'); git('commit', '-q', '-m', 'Basis');
  fs.writeFileSync(path.join(root, 'a.txt'), '2'); git('commit', '-q', '-am', 'Änderung');
  fs.writeFileSync(path.join(root, 'b.txt'), '2'); fs.writeFileSync(path.join(root, 'neu.txt'), '1');
  assert.deepEqual(changedFiles('HEAD~1', { cwd: root }), ['a.txt', 'b.txt', 'neu.txt']);
  assert.equal(changedFiles('0000000000000000000000000000000000000000', { cwd: root }), null);
  assert.equal(changedFiles('origin/gibt-es-nicht', { cwd: root }), null);
});
