// Löscht entbehrliche eigene Build-Dateien direkt; ausschließlich unter build/only-men/ und nie über Verknüpfungen.
const fs = require('node:fs');
const path = require('node:path');
const { BUILD: build } = require('./areaPaths');

function removeBuild(target) {
  const resolved = path.resolve(target), relative = path.relative(build, resolved);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('Ungültiger temporärer Buildpfad.');
  if (!fs.existsSync(resolved)) return;
  for (let current = resolved; current !== path.dirname(build); current = path.dirname(current)) {
    if (fs.lstatSync(current).isSymbolicLink()) throw new Error('Verknüpfter Buildpfad wird nicht bereinigt.');
  }
  fs.rmSync(resolved, { recursive: true, force: true });
}

module.exports = { removeBuild };
