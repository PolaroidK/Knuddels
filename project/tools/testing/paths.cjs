'use strict';
// Gemeinsame Ablageorte und sicheres Aufräumen für Tests und Werkzeuge aller Bereiche.
// Alle Pfade entstehen relativ zu dieser Datei beziehungsweise zum übergebenen Repository-Stamm,
// nie relativ zum Aufrufverzeichnis. Nutzbar aus CommonJS (require) und ESM (import).
const fs = require('node:fs');
const path = require('node:path');

const REPOSITORY_ROOT = path.resolve(__dirname, '..', '..', '..');
const AREA_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function checkAreaName(area) {
  if (typeof area !== 'string' || !AREA_NAME.test(area)) throw new Error(`Ungültiger Bereichsname: ${area}`);
  return area;
}

// Arbeitsverzeichnis eines Bereichs ist der Ort seiner package.json: project/<bereich>/project oder,
// bei dokumentierter tieferer Ebene (etwa mischwerk/project/userapp), der einzige direkte Unterordner damit.
function findProjectRoot(areaRoot) {
  const inner = path.join(areaRoot, 'project');
  if (fs.existsSync(path.join(inner, 'package.json'))) return inner;
  const candidates = fs.existsSync(inner)
    ? fs.readdirSync(inner, { withFileTypes: true })
      .filter(entry => entry.isDirectory() && fs.existsSync(path.join(inner, entry.name, 'package.json')))
      .map(entry => path.join(inner, entry.name))
    : [];
  return candidates.length === 1 ? candidates[0] : null;
}

// Ein ausdrücklich gewähltes npm-Paket (etwa das Arbeitsverzeichnis von npm run) muss im Bereich liegen.
function chosenProjectRoot(areaRoot, projectRoot) {
  const resolved = path.resolve(projectRoot), relative = path.relative(areaRoot, resolved);
  if (relative.startsWith('..') || path.isAbsolute(relative) || !fs.existsSync(path.join(resolved, 'package.json'))) {
    throw new Error(`Kein npm-Paket des Bereichs: ${resolved}`);
  }
  return resolved;
}

// Feste Orte eines Bereichs. projectRoot ist das gewählte npm-Paket oder, ohne Wahl, das einzige Paket des
// Bereichs; null, wenn der Bereich kein eindeutiges npm-Arbeitsverzeichnis hat.
function areaPaths(area, { root = REPOSITORY_ROOT, projectRoot = null } = {}) {
  checkAreaName(area);
  const repositoryRoot = path.resolve(root);
  const areaRoot = path.join(repositoryRoot, 'project', area);
  if (!fs.existsSync(areaRoot) || !fs.statSync(areaRoot).isDirectory()) throw new Error(`Bereich fehlt: project/${area}`);
  const buildRoot = path.join(repositoryRoot, 'build', area);
  return {
    area,
    repositoryRoot,
    areaRoot,
    projectRoot: projectRoot ? chosenProjectRoot(areaRoot, projectRoot) : findProjectRoot(areaRoot),
    // Temporäre Ausgaben liegen ausschließlich unter build/<bereich>/ im Repository-Stamm.
    buildRoot,
    distRoot: path.join(buildRoot, 'dist'),
    testTempRoot: path.join(buildRoot, 'test-temp'),
    // Gemeinsame Bezüge desselben Repositorys: Emulator-Laufzeit und Knuddels-API-Referenzen.
    emulatorRoot: path.join(repositoryRoot, 'project', 'emulator', 'project', 'Emulator'),
    apiRoot: path.join(repositoryRoot, 'project', 'api'),
    apiReferenceRoot: path.join(repositoryRoot, 'project', 'api', 'referenz'),
  };
}

// Weder der Pfad bis zum Ziel noch der Inhalt darf Verknüpfungen in fremde Daten enthalten.
function rejectLinkedTarget(resolved) {
  for (let current = resolved; ; current = path.dirname(current)) {
    if (fs.lstatSync(current).isSymbolicLink()) throw new Error('Verknüpfter Buildpfad wird nicht bereinigt.');
    if (current === path.dirname(current)) break;
  }
  (function rejectLinks(file) {
    const entry = fs.lstatSync(file);
    if (entry.isSymbolicLink()) throw new Error('Verknüpfter Buildinhalt wird nicht bereinigt.');
    if (entry.isDirectory()) for (const name of fs.readdirSync(file)) rejectLinks(path.join(file, name));
  })(resolved);
}

// Löscht ein eigenes Ziel direkt (kein Papierkorb), ausschließlich unterhalb von build/<bereich>/ und nie über Verknüpfungen.
function removeBuildPath(area, target, { root = REPOSITORY_ROOT } = {}) {
  const build = path.join(path.resolve(root), 'build', checkAreaName(area));
  const resolved = path.resolve(target), relative = path.relative(build, resolved);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('Ungültiger temporärer Buildpfad.');
  if (!fs.existsSync(resolved) && !isDanglingLink(resolved)) return;
  rejectLinkedTarget(resolved);
  // Kurzzeitige Windows-Sperren (etwa durch Virenscanner) fängt rmSync mit begrenzten Wiederholungen ab.
  fs.rmSync(resolved, { recursive: true, force: true, maxRetries: 3, retryDelay: 250 });
}

function isDanglingLink(file) {
  try { return fs.lstatSync(file).isSymbolicLink(); } catch { return false; }
}

// Legt einen eigenen temporären Ordner unter build/<bereich>/test-temp/ an. Mit einem node:test-Kontext t
// wird er nach dem Test entfernt, sonst räumt der Aufrufer mit removeBuildPath auf.
function tempDir(area, { t, prefix = 'test-', root = REPOSITORY_ROOT } = {}) {
  const parent = path.join(path.resolve(root), 'build', checkAreaName(area), 'test-temp');
  fs.mkdirSync(parent, { recursive: true });
  const directory = fs.mkdtempSync(path.join(parent, prefix));
  if (t) t.after(() => removeBuildPath(area, directory, { root }));
  return directory;
}

module.exports = { REPOSITORY_ROOT, areaPaths, removeBuildPath, tempDir };
