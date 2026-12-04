'use strict';
// Gemeinsames Testmodell aller npm-Pakete (Baustein npm-tests): Stufen als Ordner unter tests/, automatische
// Testsuche und Auswahl der Funktionstests nach Änderung. Die Zuordnung von Pfaden zu Einheiten steht in
// project/<bereich>/testplan.json; ausgewertet wird sie vom Baustein testauswahl (project/tools/select_tests.py).
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { areaPaths } = require('./paths.cjs');

// Reihenfolge der Stufen; Stufe 3 liegt je Einheit unter funktionen/<einheit>/.
const STAGES = ['grundlagen', 'grundtest', 'funktionen', 'abnahme'];
const DEFAULT_STAGES = ['grundlagen', 'grundtest'];
// Gemeinsame Testhelfer des Pakets; werden nie als Tests ausgeführt.
const HELPERS = 'hilfen';
const PLAN_FILE = 'testplan.json';
// node:test führt JavaScript und (ab Node 24 ohne Schalter) TypeScript mit entfernbaren Typangaben aus.
const TEST_FILE = /\.test\.(?:[cm]?[jt]s)$/;
const UNIT_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const RUNNER = 'project/tools/test-runner.mjs';
const SELECTOR = 'project/tools/select_tests.py';

const toPosix = file => file.split(path.sep).join('/');

function listTests(directory) {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : listTests(file);
    return TEST_FILE.test(entry.name) ? [file] : [];
  }).sort();
}

// Liest und prüft project/<bereich>/testplan.json im Standardformat
// {"version": 1, "einheiten": {"<einheit>": [Globs relativ zur Produktwurzel]}, "ignoriert": [Globs]}.
// Ohne Datei: null (der Bereich hat keine Funktionstests). Fehler werden gesammelt gemeldet.
function readPlan(areaRoot) {
  const file = path.join(areaRoot, PLAN_FILE);
  if (!fs.existsSync(file)) return null;
  let plan;
  try { plan = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (error) { throw new Error(`${PLAN_FILE} ist kein gültiges JSON: ${error.message}`); }
  const problems = planProblems(plan);
  if (problems.length) throw new Error(problems.join('\n'));
  return { einheiten: plan.einheiten, ignoriert: plan.ignoriert ?? [] };
}

function planProblems(plan) {
  const problems = [];
  const patterns = (label, value) => {
    if (!Array.isArray(value) || !value.length || value.some(entry => typeof entry !== 'string' || !entry || entry.includes('\\') || entry.startsWith('/') || entry.startsWith('./') || entry.split('/').includes('..'))) {
      problems.push(`${PLAN_FILE}: ${label} muss eine Liste von Pfadmustern mit / relativ zur Produktwurzel sein.`);
    }
  };
  if (!plan || typeof plan !== 'object' || Array.isArray(plan)) return [`${PLAN_FILE}: Objekt mit "version", "einheiten" und "ignoriert" erwartet.`];
  for (const key of Object.keys(plan)) if (!['version', 'einheiten', 'ignoriert'].includes(key)) problems.push(`${PLAN_FILE}: unbekannter Schlüssel "${key}".`);
  if (plan.version !== 1) problems.push(`${PLAN_FILE}: "version" muss 1 sein.`);
  if (!plan.einheiten || typeof plan.einheiten !== 'object' || Array.isArray(plan.einheiten) || !Object.keys(plan.einheiten).length) problems.push(`${PLAN_FILE}: "einheiten" muss mindestens eine Einheit enthalten.`);
  if (plan.ignoriert !== undefined) patterns('ignoriert', plan.ignoriert);
  for (const unit of Object.keys(plan.einheiten ?? {})) {
    if (!UNIT_NAME.test(unit)) problems.push(`${PLAN_FILE}: ungültiger Einheitenname "${unit}" (kebab-case).`);
    patterns(`einheiten.${unit}`, plan.einheiten[unit]);
  }
  return problems;
}

// Testdateien der gewählten Stufen, relativ zum Paket. units begrenzt Stufe 3 auf diese Einheiten.
function discoverTests(projectRoot, stages, units = null) {
  const tests = path.join(projectRoot, 'tests');
  return stages.flatMap(stage => {
    if (stage !== 'funktionen') return listTests(path.join(tests, stage));
    const folder = path.join(tests, stage);
    const names = units ?? (fs.existsSync(folder) ? fs.readdirSync(folder).sort() : []);
    return names.flatMap(unit => listTests(path.join(folder, unit)));
  }).map(file => toPosix(path.relative(projectRoot, file)));
}

// Einheiten des Bereichs, deren Pfade sich seit ref geändert haben, über den Baustein testauswahl.
// null bedeutet: ref ist nicht auflösbar (etwa erster Push eines Branches oder manueller Start), alle laufen.
function selectUnits(area, ref, { root, python } = {}) {
  const { repositoryRoot } = areaPaths(area, root ? { root } : {});
  if (!ref || /^0+$/.test(ref)) return null;
  try {
    execFileSync('git', ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], { cwd: repositoryRoot, stdio: 'ignore' });
  } catch { return null; }
  const interpreter = python ?? process.env.PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');
  const output = execFileSync(interpreter, ['-B', path.join(repositoryRoot, SELECTOR), '--base', ref],
    { cwd: repositoryRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  return JSON.parse(output)[area] ?? [];
}

// Erwartete npm-Skripte eines Pakets; der relative Runnerpfad hängt von der Tiefe des Pakets ab.
function expectedScripts(area, projectRoot, repositoryRoot) {
  const runner = toPosix(path.relative(projectRoot, path.join(repositoryRoot, RUNNER)));
  const base = `node ${runner} ${area}`;
  return {
    test: base,
    'test:changed': `${base} --stufe funktionen --geaendert`,
    'test:acceptance': `${base} --stufe abnahme`,
    'test:all': `${base} --stufe alle`,
  };
}

// Ein Skript ruft den Runner direkt auf oder bettet genau diesen Aufruf in Anführungszeichen ein,
// etwa in firebase emulators:exec "<aufruf>".
const runsCommand = (script, command) => typeof script === 'string'
  && (script === command || script.includes(`"${command}"`) || script.includes(`'${command}'`));

// Strukturprüfung eines npm-Pakets: Stufenordner, Einheiten aus testplan.json und npm-Skripte.
// projectRoot wählt das Paket (Standard: das einzige Paket des Bereichs); grundtest verlangt tests/grundtest/,
// wenn der Grundtest des Produkts in diesem Paket liegt. files sind optional die Repository-relativen
// Dateien des Bestands, um verstreute Testdateien zu finden.
function checkTestLayout(area, { root, files, projectRoot: chosen, grundtest = true } = {}) {
  const paths = areaPaths(area, { ...(root ? { root } : {}), ...(chosen ? { projectRoot: chosen } : {}) });
  const { projectRoot, repositoryRoot, areaRoot } = paths;
  if (!projectRoot) return [`project/${area}: kein eindeutiges npm-Arbeitsverzeichnis gefunden.`];
  const label = toPosix(path.relative(repositoryRoot, projectRoot));
  const tests = path.join(projectRoot, 'tests');
  const problems = [];
  if (!fs.existsSync(tests)) return [`${label}/tests/ fehlt.`];
  for (const entry of fs.readdirSync(tests, { withFileTypes: true })) {
    // Gemischte Produkte (npm und .NET): ein xUnit-Projekt tests/<Name>.Tests/ mit <Name>.Tests.csproj gehört zum Baustein dotnet-tests.
    const dotnet = entry.isDirectory() && entry.name.endsWith('.Tests') && fs.existsSync(path.join(tests, entry.name, `${entry.name}.csproj`));
    if (!dotnet && (!entry.isDirectory() || ![...STAGES, HELPERS].includes(entry.name))) problems.push(`${label}/tests/${entry.name}: erlaubt sind nur ${[...STAGES, HELPERS].join('/, ')}/.`);
  }
  for (const stage of STAGES) {
    if (fs.existsSync(path.join(tests, stage)) && !discoverTests(projectRoot, [stage]).length) problems.push(`${label}/tests/${stage}/ enthält keine Testdateien.`);
  }
  if (grundtest && !discoverTests(projectRoot, ['grundtest']).length) problems.push(`${label}/tests/grundtest/ fehlt: Jedes Produkt besitzt einen Grundtest (Stufe 2).`);
  for (const file of listTests(path.join(tests, HELPERS))) problems.push(`${label}/${toPosix(path.relative(projectRoot, file))}: Testhelfer werden nie ausgeführt; Tests gehören in einen Stufenordner.`);
  let plan = null;
  try { plan = readPlan(areaRoot); } catch (error) { problems.push(...error.message.split('\n').map(line => `project/${area}/${line}`)); }
  const folder = path.join(tests, 'funktionen');
  for (const entry of fs.existsSync(folder) ? fs.readdirSync(folder, { withFileTypes: true }) : []) {
    if (!entry.isDirectory()) problems.push(`${label}/tests/funktionen/${entry.name}: nur Ordner je Einheit erlaubt.`);
    else if (!plan || !(entry.name in plan.einheiten)) problems.push(`${label}/tests/funktionen/${entry.name}: Einheit fehlt in project/${area}/${PLAN_FILE}.`);
  }
  const prefix = label + '/';
  for (const file of files ?? []) {
    if (file.startsWith(prefix) && TEST_FILE.test(file) && !file.startsWith(`${prefix}tests/`) && !file.includes('/node_modules/')) {
      problems.push(`${file}: Testdateien liegen in einem Stufenordner unter tests/.`);
    }
  }
  let scripts = {};
  try { scripts = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8')).scripts ?? {}; } catch (error) { problems.push(`${label}/package.json: ${error.message}`); }
  const expected = expectedScripts(area, projectRoot, repositoryRoot);
  const required = ['test', 'test:changed', ...(fs.existsSync(path.join(tests, 'abnahme')) ? ['test:acceptance'] : [])];
  for (const [name, command] of Object.entries(expected)) {
    if (name === 'test:acceptance' && !required.includes(name)) {
      if (name in scripts) problems.push(`${label}/package.json: Skript "test:acceptance" setzt tests/abnahme/ voraus.`);
    } else if ((required.includes(name) || name in scripts) && !runsCommand(scripts[name], command)) {
      problems.push(`${label}/package.json: Skript "${name}" muss "${command}" ausführen.`);
    }
  }
  return problems;
}

module.exports = {
  STAGES, DEFAULT_STAGES, PLAN_FILE, readPlan, discoverTests, selectUnits, expectedScripts, checkTestLayout,
};
