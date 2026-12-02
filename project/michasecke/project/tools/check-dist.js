'use strict';

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { copyApplication } = require('./sync-upload');
const verifyBuild = require('./verify-build');
// Gemeinsame Ablageorte und sicheres Löschen unter build/michasecke/ (project/tools/testing/paths.cjs).
const { areaPaths, removeBuildPath } = require('../../../tools/testing/paths.cjs');
const { buildRoot, distRoot, projectRoot } = areaPaths('michasecke');

function walk(root, directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const absolute = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(root, absolute) : [path.relative(root, absolute).replace(/\\/g, '/')];
  });
}

function digest(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function manifest(root) {
  return walk(root, root).sort().map(relativePath => ({
    path: relativePath,
    size: fs.statSync(path.join(root, relativePath)).size,
    sha256: digest(path.join(root, relativePath))
  }));
}

function checkDist() {
  assert(fs.existsSync(distRoot), 'Der erzeugte FTP-Kandidat build/michasecke/dist/ fehlt. Zuerst npm run build ausführen.');
  if (fs.existsSync(buildRoot) && fs.lstatSync(buildRoot).isSymbolicLink()) throw new Error('Build-Arbeitsordner darf kein Link sein.');
  fs.mkdirSync(buildRoot, { recursive: true });
  const temporary = fs.mkdtempSync(path.join(buildRoot, 'michasecke-dist-check-'));
  assert(temporary.startsWith(buildRoot + path.sep), 'Prüfpfad verlässt build/.');
  const candidate = path.join(temporary, 'dist');
  try {
    copyApplication(projectRoot, candidate);
    verifyBuild(candidate);
    verifyBuild(distRoot);
    assert.deepStrictEqual(manifest(distRoot), manifest(candidate),
      'dist/ entspricht nicht exakt dem reproduzierbaren Build aus project/src.');
    return manifest(distRoot);
  } finally {
    removeBuildPath('michasecke', temporary);
  }
}

if (require.main === module) {
  try {
    const files = checkDist();
    const bytes = files.reduce((sum, file) => sum + file.size, 0);
    console.log(`dist-Prüfung erfolgreich: ${files.length} Dateien, ${bytes} Bytes, exakt reproduzierbar.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { checkDist, manifest };
