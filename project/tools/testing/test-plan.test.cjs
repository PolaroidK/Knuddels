const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { tempDir } = require('./paths.cjs');
const { readPlan, discoverTests, selectUnits, checkTestLayout } = require('./test-plan.cjs');

const PASS = "require('node:test').test('besteht', () => {});\n";
const PLAN = { version: 1, einheiten: { billard: ['project/src/billard/**'], wuerfel: ['project/src/wuerfel/*.js', 'app/**'] }, ignoriert: ['docs/**'] };

// Beispielbereich project/probe mit npm-Paket project/probe/project und Testplan in der Produktwurzel.
function fakeArea(t, { plan = PLAN, scripts, extra = {} } = {}) {
  const root = tempDir('tools', { t, prefix: 'testplan-' });
  const area = path.join(root, 'project', 'probe');
  const project = path.join(area, 'project');
  const base = 'node ../../tools/test-runner.mjs probe';
  const files = {
    'project/package.json': JSON.stringify({ scripts: scripts ?? { test: base, 'test:changed': `${base} --stufe funktionen --geaendert`, 'test:acceptance': `${base} --stufe abnahme` } }),
    'testplan.json': plan === null ? null : JSON.stringify(plan),
    'project/tests/grundlagen/speichern.test.js': PASS,
    'project/tests/grundtest/ablauf.test.cjs': PASS,
    'project/tests/funktionen/billard/billard-regeln.test.js': PASS,
    'project/tests/funktionen/wuerfel/wuerfel-regeln.test.mts': "import { test } from 'node:test'; const wurf: number = 6; test('besteht', () => {});\n",
    'project/tests/abnahme/simulation.test.js': PASS,
    'project/tests/hilfen/app.cjs': 'module.exports = {};\n',
    ...extra,
  };
  for (const [file, content] of Object.entries(files)) {
    if (content === null) continue;
    fs.mkdirSync(path.dirname(path.join(area, file)), { recursive: true });
    fs.writeFileSync(path.join(area, file), content);
  }
  return { root, area, project };
}

test('Stufen werden als Ordner gefunden, Testhelfer nie', t => {
  const { project } = fakeArea(t);
  assert.deepEqual(discoverTests(project, ['grundlagen', 'grundtest']), ['tests/grundlagen/speichern.test.js', 'tests/grundtest/ablauf.test.cjs']);
  assert.deepEqual(discoverTests(project, ['funktionen']), ['tests/funktionen/billard/billard-regeln.test.js', 'tests/funktionen/wuerfel/wuerfel-regeln.test.mts']);
  assert.deepEqual(discoverTests(project, ['funktionen'], ['wuerfel']), ['tests/funktionen/wuerfel/wuerfel-regeln.test.mts']);
});

test('Testplan im Standardformat; fehlender Plan heißt keine Funktionstests, Fehler werden gesammelt', t => {
  assert.deepEqual(readPlan(fakeArea(t).area), { einheiten: PLAN.einheiten, ignoriert: PLAN.ignoriert });
  assert.equal(readPlan(fakeArea(t, { plan: null }).area), null);
  const broken = fakeArea(t, { plan: { version: 2, einheiten: { Billard: ['src/**'], wuerfel: ['..\\fremd'] }, alle_bei: [] } });
  assert.throws(() => readPlan(broken.area), error => /unbekannter Schlüssel "alle_bei"/.test(error.message)
    && /"version" muss 1 sein/.test(error.message) && /Einheitenname "Billard"/.test(error.message) && /einheiten\.wuerfel muss/.test(error.message));
});

test('Auswahl nach Änderung über den Baustein testauswahl; unbekannter Stand wählt alle', t => {
  const { root, area } = fakeArea(t);
  fs.mkdirSync(path.join(root, 'project', 'tools'), { recursive: true });
  fs.copyFileSync(path.join(__dirname, '..', 'select_tests.py'), path.join(root, 'project', 'tools', 'select_tests.py'));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'core.autocrlf=false', ...args], { cwd: root, encoding: 'utf8' });
  git('init', '-q', '-b', 'main'); git('add', '.'); git('commit', '-q', '-m', 'Basis');
  fs.mkdirSync(path.join(area, 'app'), { recursive: true });
  fs.writeFileSync(path.join(area, 'app', 'Wurf.kt'), 'Würfel');
  fs.mkdirSync(path.join(area, 'docs'), { recursive: true });
  fs.writeFileSync(path.join(area, 'docs', 'NOTIZ.md'), 'Dokument');
  git('add', '.'); git('commit', '-q', '-m', 'Änderung');
  assert.deepEqual(selectUnits('probe', 'HEAD~1', { root }), ['wuerfel']);
  assert.equal(selectUnits('probe', '0000000000000000000000000000000000000000', { root }), null);
  assert.equal(selectUnits('probe', 'origin/gibt-es-nicht', { root }), null);
});

test('Strukturprüfung erzwingt Stufenordner, Grundtest, Einheiten des Plans, Testorte und npm-Skripte', t => {
  assert.deepEqual(checkTestLayout('probe', { root: fakeArea(t).root }), []);
  const broken = fakeArea(t, {
    plan: { version: 1, einheiten: { billard: ['project/src/billard/**'] } },
    scripts: { test: 'node tools/runTests.js', 'test:changed': 'node ../../tools/test-runner.mjs probe --stufe funktionen --geaendert' },
    extra: { 'project/tests/grundtest/ablauf.test.cjs': null, 'project/tests/backend/alt.test.js': PASS, 'project/tests/hilfen/vergessen.test.js': PASS },
  });
  fs.rmSync(path.join(broken.project, 'tests', 'abnahme'), { recursive: true });
  const problems = checkTestLayout('probe', { root: broken.root, files: ['project/probe/project/src/verstreut.test.js'] }).join('\n');
  for (const expected of [/tests\/backend: erlaubt sind nur/, /tests\/grundtest\/ fehlt/, /hilfen\/vergessen\.test\.js: Testhelfer/,
    /src\/verstreut\.test\.js: Testdateien liegen/, /funktionen\/wuerfel: Einheit fehlt in project\/probe\/testplan\.json/,
    /Skript "test" muss "node \.\.\/\.\.\/tools\/test-runner\.mjs probe" ausführen/]) {
    assert.match(problems, expected);
  }
  assert.doesNotMatch(problems, /test:changed|test:acceptance/);
});

test('Weiteres Paket eines Bereichs: ohne eigenen Grundtest prüfbar, Runner darf in einen Emulatoraufruf eingebettet sein', t => {
  const { root, area } = fakeArea(t);
  const web = path.join(area, 'web');
  const base = 'node ../../tools/test-runner.mjs probe';
  fs.mkdirSync(path.join(web, 'tests', 'funktionen', 'billard'), { recursive: true });
  fs.writeFileSync(path.join(web, 'tests', 'funktionen', 'billard', 'billard-web.test.js'), PASS);
  fs.writeFileSync(path.join(web, 'package.json'), JSON.stringify({ scripts: {
    test: `firebase emulators:exec --only firestore "${base}"`, 'test:changed': `${base} --stufe funktionen --geaendert` } }));
  assert.deepEqual(checkTestLayout('probe', { root, projectRoot: web, grundtest: false }), []);
  assert.match(checkTestLayout('probe', { root, projectRoot: web }).join('\n'), /tests\/grundtest\/ fehlt/);
});
