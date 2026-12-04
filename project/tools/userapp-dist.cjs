'use strict';
// Gemeinsamer Ausgabevergleich der UserApps (check:dist): Ein frisch gebauter Kandidat unter build/<bereich>/
// muss byteweise dem FTP-Kandidaten build/<bereich>/dist entsprechen. Den Build selbst liefert jeder Bereich.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { areaPaths, removeBuildPath } = require('./testing/paths.cjs');

// Alle Dateien unterhalb von root als sortierte Pfade mit Schrägstrich.
function listFiles(root, base = root) {
  return fs.readdirSync(root, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(root, entry.name);
    return entry.isDirectory() ? listFiles(full, base) : [path.relative(base, full).split(path.sep).join('/')];
  }).sort();
}

// Pfad, Größe und SHA-256 jeder Datei; Grundlage des Vergleichs.
function distManifest(root) {
  return listFiles(root).map(file => {
    const bytes = fs.readFileSync(path.join(root, file));
    return { path: file, size: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex') };
  });
}

// Abweichende, fehlende oder zusätzliche Pfade zwischen zwei Ständen.
function distDifferences(expected, actual) {
  const left = new Map(distManifest(expected).map(entry => [entry.path, entry.sha256]));
  const right = fs.existsSync(actual) ? new Map(distManifest(actual).map(entry => [entry.path, entry.sha256])) : new Map();
  return [...new Set([...left.keys(), ...right.keys()])].filter(file => left.get(file) !== right.get(file)).sort();
}

// Baut mit build(target) einen Kandidaten in einem eigenen Ordner unter build/<bereich>/, vergleicht ihn mit
// build/<bereich>/dist und räumt ihn in jedem Fall wieder ab. Liefert die Zahl der verglichenen Dateien.
function checkDist(area, build, { root } = {}) {
  const options = root ? { root } : {};
  const { buildRoot, distRoot } = areaPaths(area, options);
  if (!fs.existsSync(distRoot)) throw new Error(`Der FTP-Kandidat build/${area}/dist fehlt. Zuerst npm run build ausführen.`);
  if (fs.lstatSync(buildRoot).isSymbolicLink()) throw new Error('Der Build-Arbeitsordner darf keine Verknüpfung sein.');
  const work = fs.mkdtempSync(path.join(buildRoot, 'dist-check-'));
  try {
    const candidate = path.join(work, 'dist');
    build(candidate);
    const differences = distDifferences(candidate, distRoot);
    if (differences.length) {
      throw new Error(`build/${area}/dist weicht vom frischen Build ab (npm run build --prefix project/${area}): ` +
        differences.slice(0, 10).join(', ') + (differences.length > 10 ? ' …' : ''));
    }
    return listFiles(candidate).length;
  } finally {
    removeBuildPath(area, work, options);
  }
}

module.exports = { listFiles, distManifest, distDifferences, checkDist };
