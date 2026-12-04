import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parseArguments, run } from './test-runner.mjs';
import { tempDir } from './testing/paths.cjs';

// Beispielbereich project/probe mit Paket project/probe/project; der Grundtest schreibt seinen TEMP-Ort, damit der Lauf ihn prüfen kann.
function fakeArea(t, { failing = false } = {}) {
  const root = tempDir('tools', { t, prefix: 'runner-' });
  const project = path.join(root, 'project', 'probe', 'project');
  fs.mkdirSync(project, { recursive: true });
  fs.writeFileSync(path.join(root, 'project', 'probe', 'testplan.json'), JSON.stringify({ version: 1, einheiten: { billard: ['project/src/billard/**'] } }));
  const files = {
    'package.json': '{}',
    'tests/grundlagen/basis.test.js': `require('node:test').test('besteht', () => { require('node:assert').ok(${!failing}); });\n`,
    'tests/grundtest/ablauf.test.js': "require('node:test').test('TEMP liegt unter build', () => { require('node:fs').writeFileSync(require('node:path').join(__dirname, 'temp.txt'), require('node:os').tmpdir()); });\n",
    'tests/funktionen/billard/billard-regeln.test.js': "require('node:test').test('besteht', () => {});\n",
    'tests/grundlagen/typen.test.mts': "import { test } from 'node:test';\nconst wert: number = 1;\ntest('TypeScript läuft ohne Übersetzung', () => { if (wert !== 1) throw new Error('falsch'); });\n",
  };
  for (const [file, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(project, file)), { recursive: true });
    fs.writeFileSync(path.join(project, file), content);
  }
  return { root, project };
}

test('Aufruf: Standard ist Stufe 1 und 2, alle umfasst jede Stufe, --geaendert verlangt Funktionstests', () => {
  assert.deepEqual(parseArguments(['probe']).stages, ['grundlagen', 'grundtest']);
  assert.deepEqual(parseArguments(['probe', '--stufe', 'alle']).stages, ['grundlagen', 'grundtest', 'funktionen', 'abnahme']);
  assert.equal(parseArguments(['probe', '--stufe', 'funktionen', '--geaendert', 'abc']).changedRef, 'abc');
  assert.equal(parseArguments(['probe', '--stufe', 'funktionen', '--geaendert', '']).changedRef, 'origin/main');
  assert.equal(parseArguments(['probe', '--stufe', 'funktionen', '--geaendert', '--liste']).changedRef, 'origin/main');
  process.env.TEST_BASIS = 'basis';
  try { assert.equal(parseArguments(['probe', '--stufe', 'funktionen', '--geaendert']).changedRef, 'basis'); } finally { delete process.env.TEST_BASIS; }
  assert.throws(() => parseArguments(['probe', '--geaendert', 'abc']), /verlangt --stufe funktionen/);
  assert.throws(() => parseArguments(['probe', '--stufe', 'unit']), /Unbekannte Stufe: unit/);
  assert.throws(() => parseArguments([]), /Aufruf:/);
});

test('Lauf startet node --test mit TEMP unter build/<bereich>/test-temp, reicht den Exitcode durch und räumt auf', async t => {
  const { root, project } = fakeArea(t);
  assert.equal(await run(['probe'], { root, stdio: 'ignore' }), 0);
  const temporary = fs.readFileSync(path.join(project, 'tests', 'grundtest', 'temp.txt'), 'utf8');
  assert.ok(temporary.startsWith(path.join(root, 'build', 'probe', 'test-temp') + path.sep), temporary);
  assert.equal(fs.existsSync(temporary), false);
  assert.equal(await run(['probe'], { root: fakeArea(t, { failing: true }).root, stdio: 'ignore' }), 1);
});

test('nicht auflösbarer Vergleichsstand wählt alle Funktionstests, fehlende verlangte Stufen sind ein Fehler', async t => {
  const { root } = fakeArea(t);
  const logged = [];
  t.mock.method(console, 'log', message => logged.push(message));
  assert.equal(await run(['probe', '--stufe', 'funktionen', '--geaendert', 'gibt-es-nicht/zweig', '--liste'], { root }), 0);
  assert.match(logged.join('\n'), /nicht verfügbar: alle Funktionstests[\s\S]*tests\/funktionen\/billard\/billard-regeln\.test\.js/);
  assert.throws(() => run(['probe', '--stufe', 'abnahme'], { root }), /Keine Testdateien für abnahme/);
  fs.rmSync(path.join(root, 'project', 'probe', 'project', 'tests', 'grundlagen'), { recursive: true });
  fs.rmSync(path.join(root, 'project', 'probe', 'project', 'tests', 'grundtest'), { recursive: true });
  assert.equal(await run(['probe'], { root }), 0);
  assert.match(logged.at(-1), /Keine Tests der Stufen grundlagen, grundtest in diesem Paket/);
});

test('Paket ist das Arbeitsverzeichnis von npm run; so hat ein Bereich mehrere npm-Pakete', async t => {
  const { root } = fakeArea(t);
  const web = path.join(root, 'project', 'probe', 'web');
  fs.mkdirSync(path.join(web, 'tests', 'grundlagen'), { recursive: true });
  fs.writeFileSync(path.join(web, 'package.json'), '{}');
  fs.writeFileSync(path.join(web, 'tests', 'grundlagen', 'web.test.js'), "require('node:test').test('besteht', () => {});\n");
  const logged = [];
  t.mock.method(console, 'log', message => logged.push(message));
  assert.equal(await run(['probe', '--liste'], { root, cwd: web }), 0);
  assert.deepEqual(logged, ['tests/grundlagen/web.test.js']);
});
