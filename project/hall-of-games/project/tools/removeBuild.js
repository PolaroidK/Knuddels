// Löscht entbehrliche eigene Build- und Testdateien unter build/hall-of-games/ direkt.
// Ein Papierkorb ist nicht erforderlich; die Pfadprüfungen bleiben verbindlich.
const fs = require('node:fs');
const path = require('node:path');
const { BUILD_ROOT: build } = require('./areaPaths');

// Weder der Pfad bis zum Ziel noch der Inhalt darf Verknüpfungen in fremde Daten enthalten.
function rejectLinkedTarget(resolved) {
  for (let current = resolved; ; current = path.dirname(current)) {
    if (fs.lstatSync(current).isSymbolicLink()) throw new Error('Verknüpfter Buildpfad wird nicht bereinigt.');
    if (current === path.dirname(current)) break;
  }
  (function rejectLinks(file) {
    const entry = fs.lstatSync(file);
    if (entry.isSymbolicLink()) throw new Error('Verknüpfter Buildinhalt wird nicht bereinigt.');
    if (entry.isDirectory()) fs.readdirSync(file).forEach(name => rejectLinks(path.join(file, name)));
  })(resolved);
}

// Nur aufgelöste Ziele unterhalb des eigenen Ausgabeorts werden gelöscht.
function removeBuild(target) {
  const resolved = path.resolve(target), relative = path.relative(build, resolved);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('Ungültiger temporärer Buildpfad.');
  if (!fs.existsSync(resolved)) return;
  rejectLinkedTarget(resolved);
  // Kurzzeitige Windows-Sperren (etwa durch Virenscanner) fängt rmSync mit begrenzten Wiederholungen ab.
  fs.rmSync(resolved, { recursive: true, force: true, maxRetries: 3, retryDelay: 250 });
}

module.exports = { removeBuild };
