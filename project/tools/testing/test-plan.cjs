'use strict';
// Gemeinsames Testmodell aller npm-Bereiche: Stufen als Ordner, automatische Testsuche, Zuordnung von
// Pfaden zu Funktionstests als Daten (tests/testplan.json) und die Auswahl nach Änderung.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { areaPaths } = require('./paths.cjs');

// Reihenfolge der Stufen; Stufe 3 liegt je Einheit unter funktionen/<einheit>/.
const STAGES = ['grundlagen', 'grundtest', 'funktionen', 'abnahme'];
const DEFAULT_STAGES = ['grundlagen', 'grundtest'];
// Gemeinsame Testhelfer des Bereichs; werden nie als Tests ausgeführt.
const HELPERS = 'hilfen';
const PLAN_FILE = 'testplan.json';
const TEST_FILE = /\.test\.(?:js|cjs|mjs)$/;
const UNIT_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const RUNNER = 'project/tools/test-runner.mjs';

const toPosix = file => file.split(path.sep).join('/');

// Kleines Glob ohne Abhängigkeit: ** über Ordnergrenzen, * und ? innerhalb eines Pfadteils.
function globToRegExp(pattern) {
  let source = '';
  for (let index = 0; index < pattern.length; index++) {
    const char = pattern[index];
    if (char === '*' && pattern[index + 1] === '*') {
      const slash = pattern[index + 2] === '/';
      source += slash ? '(?:.*/)?' : '.*';
      index += slash ? 2 : 1;
    } else if (char === '*') source += '[^/]*';
    else if (char === '?') source += '[^/]';
    else source += char.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${source}$`);
}
const matchesPattern = (file, pattern) => globToRegExp(pattern).test(file);

function listTests(directory) {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : listTests(file);
    return TEST_FILE.test(entry.name) ? [file] : [];
  }).sort();
}

// Liest und prüft tests/testplan.json. Fehler werden gesammelt und zusammen gemeldet.
function readPlan(projectRoot) {
  const file = path.join(projectRoot, 'tests', PLAN_FILE);
  if (!fs.existsSync(file)) throw new Error(`tests/${PLAN_FILE} fehlt in ${toPosix(projectRoot)}.`);
  let plan;
  try { plan = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (error) { throw new Error(`tests/${PLAN_FILE} ist kein gültiges JSON: ${error.message}`); }
  const problems = planProblems(plan, projectRoot);
  if (problems.length) throw new Error(problems.join('\n'));
  return { einheiten: plan.einheiten, alle_bei: plan.alle_bei ?? [] };
}

function planProblems(plan, projectRoot) {
  const problems = [];
  const patterns = (label, value) => {
    if (!Array.isArray(value) || value.some(entry => typeof entry !== 'string' || !entry || entry.includes('\\') || entry.startsWith('./') || entry.includes('..'))) {
      problems.push(`testplan.json: ${label} muss eine Liste von Pfadmustern mit / sein (relativ zum Arbeitsverzeichnis oder mit führendem / zum Repository-Stamm).`);
    }
  };
  if (!plan || typeof plan !== 'object' || Array.isArray(plan)) return ['testplan.json: Objekt mit "einheiten" erwartet.'];
  for (const key of Object.keys(plan)) if (!['einheiten', 'alle_bei'].includes(key)) problems.push(`testplan.json: unbekannter Schlüssel "${key}".`);
  if (!plan.einheiten || typeof plan.einheiten !== 'object' || Array.isArray(plan.einheiten)) problems.push('testplan.json: "einheiten" muss ein Objekt sein.');
  if (plan.alle_bei !== undefined) patterns('alle_bei', plan.alle_bei);
  const units = Object.keys(plan.einheiten ?? {});
  for (const unit of units) {
    if (!UNIT_NAME.test(unit)) problems.push(`testplan.json: ungültiger Einheitenname "${unit}".`);
    patterns(`einheiten.${unit}`, plan.einheiten[unit]);
    if (!listTests(path.join(projectRoot, 'tests', 'funktionen', unit)).length) problems.push(`testplan.json: Einheit "${unit}" hat keine Tests unter tests/funktionen/${unit}/.`);
  }
  const folder = path.join(projectRoot, 'tests', 'funktionen');
  for (const entry of fs.existsSync(folder) ? fs.readdirSync(folder, { withFileTypes: true }) : []) {
    if (!entry.isDirectory()) problems.push(`tests/funktionen/${entry.name}: nur Ordner je Einheit erlaubt.`);
    else if (!units.includes(entry.name)) problems.push(`tests/funktionen/${entry.name}: Einheit fehlt in testplan.json.`);
  }
  return problems;
}

// Testdateien der gewählten Stufen, relativ zum Arbeitsverzeichnis. units begrenzt Stufe 3 auf diese Einheiten.
function discoverTests(projectRoot, stages, units = null) {
  const tests = path.join(projectRoot, 'tests');
  return stages.flatMap(stage => {
    if (stage !== 'funktionen') return listTests(path.join(tests, stage));
    const folder = path.join(tests, stage);
    const names = units ?? (fs.existsSync(folder) ? fs.readdirSync(folder).sort() : []);
    return names.flatMap(unit => listTests(path.join(folder, unit)));
  }).map(file => toPosix(path.relative(projectRoot, file)));
}

// Auswahl der Einheiten aus geänderten Dateien (Repository-relativ, mit /). projectPrefix ist das
// Arbeitsverzeichnis relativ zum Stamm, etwa project/hall-of-games/project. Ergebnis: Liste der Einheiten.
function selectUnits(plan, changedFiles, projectPrefix) {
  const units = Object.keys(plan.einheiten);
  const inProject = file => file.startsWith(projectPrefix + '/') ? file.slice(projectPrefix.length + 1) : null;
  const hits = (file, pattern) => pattern.startsWith('/') ? matchesPattern(file, pattern.slice(1))
    : inProject(file) !== null && matchesPattern(inProject(file), pattern);
  const selected = new Set();
  for (const file of changedFiles) {
    const local = inProject(file);
    // Eine geänderte Zuordnung kann jede Einheit betreffen.
    if (local === `tests/${PLAN_FILE}` || plan.alle_bei.some(pattern => hits(file, pattern))) return units.slice().sort();
    const own = local && /^tests\/funktionen\/([^/]+)\//.exec(local);
    if (own && units.includes(own[1])) selected.add(own[1]);
    for (const unit of units) if (plan.einheiten[unit].some(pattern => hits(file, pattern))) selected.add(unit);
  }
  return [...selected].sort();
}

// Geänderte Dateien gegenüber ref: Commits seit der gemeinsamen Basis plus geänderte und neue Arbeitsdateien.
// null bedeutet: ref ist nicht auflösbar (etwa erster Push eines Branches) und alle Funktionstests laufen.
function changedFiles(ref, { cwd }) {
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
  if (!ref || /^0+$/.test(ref)) return null;
  try { git('rev-parse', '--verify', '--quiet', `${ref}^{commit}`); } catch { return null; }
  let committed;
  try { committed = git('diff', '--name-only', '--no-renames', `${ref}...HEAD`); } catch { return null; }
  const working = git('diff', '--name-only', '--no-renames', 'HEAD');
  const untracked = git('ls-files', '--others', '--exclude-standard', '--full-name');
  // git diff liefert Repository-relative Pfade, ls-files mit --full-name ebenso.
  return [...new Set(`${committed}\n${working}\n${untracked}`.split('\n').map(line => line.trim()).filter(Boolean))].sort();
}

// Erwartete npm-Skripte eines umgestellten Bereichs; der relative Pfad hängt von der Tiefe des Arbeitsverzeichnisses ab.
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

// Strukturprüfung für Bereiche mit tests/testplan.json: Ordner, Testplan und npm-Skripte.
// files sind optional die Repository-relativen Dateien des Bestands, um verstreute Testdateien zu finden.
function checkTestLayout(area, { root, files } = {}) {
  const paths = areaPaths(area, root ? { root } : {});
  const { projectRoot, repositoryRoot } = paths;
  if (!projectRoot) return [`project/${area}: kein eindeutiges npm-Arbeitsverzeichnis gefunden.`];
  const label = toPosix(path.relative(repositoryRoot, projectRoot));
  const tests = path.join(projectRoot, 'tests');
  const problems = [];
  for (const entry of fs.readdirSync(tests, { withFileTypes: true })) {
    if (entry.isFile() && entry.name === PLAN_FILE) continue;
    if (!entry.isDirectory() || ![...STAGES, HELPERS].includes(entry.name)) problems.push(`${label}/tests/${entry.name}: erlaubt sind nur ${[...STAGES, HELPERS].join('/, ')}/ und ${PLAN_FILE}.`);
  }
  for (const stage of STAGES) {
    if (fs.existsSync(path.join(tests, stage)) && !discoverTests(projectRoot, [stage]).length) problems.push(`${label}/tests/${stage}/ enthält keine Testdateien.`);
  }
  if (!discoverTests(projectRoot, ['grundtest']).length) problems.push(`${label}/tests/grundtest/ fehlt: Jedes Produkt besitzt einen Grundtest (Stufe 2).`);
  for (const file of listTests(path.join(tests, HELPERS))) problems.push(`${label}/${toPosix(path.relative(projectRoot, file))}: Testhelfer werden nie ausgeführt; Tests gehören in einen Stufenordner.`);
  try { readPlan(projectRoot); } catch (error) { problems.push(...error.message.split('\n').map(line => `${label}/tests/${line}`)); }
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
    } else if ((required.includes(name) || name in scripts) && scripts[name] !== command) {
      problems.push(`${label}/package.json: Skript "${name}" muss "${command}" lauten.`);
    }
  }
  return problems;
}

module.exports = {
  STAGES, DEFAULT_STAGES, PLAN_FILE, matchesPattern, readPlan, discoverTests, selectUnits, changedFiles, expectedScripts, checkTestLayout,
};
