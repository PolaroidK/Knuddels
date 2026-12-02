'use strict';

const fs = require('fs');
const path = require('path');
const verifyBuild = require('./verify-build');
const { writeReleaseMetadata } = require('./release-metadata');
// Gemeinsame Ablageorte und sicheres Löschen unter build/michasecke/ (project/tools/testing/paths.cjs).
const { areaPaths, removeBuildPath } = require('../../../tools/testing/paths.cjs');
const { buildRoot, distRoot, projectRoot } = areaPaths('michasecke');

function copyDirectory(source, target) {
  fs.cpSync(source, target, { recursive: true, errorOnExist: true, force: false });
}

function copyApplication(sourceProject, stagingRoot) {
  const backend = path.join(sourceProject, 'src', 'backend');
  fs.mkdirSync(stagingRoot, { recursive: false });
  fs.copyFileSync(path.join(sourceProject, 'config', 'app.config'), path.join(stagingRoot, 'app.config'));
  ['config.js', 'main.js'].forEach(name => fs.copyFileSync(path.join(backend, name), path.join(stagingRoot, name)));
  fs.mkdirSync(path.join(stagingRoot, 'server'));
  ['foundation-module-manifest.js', 'application-module-manifest.js'].forEach(name => {
    fs.copyFileSync(path.join(backend, 'composition', name), path.join(stagingRoot, 'server', name));
  });
  ['controllers', 'domain', 'infrastructure', 'projections', 'repositories', 'transport'].forEach(name => {
    copyDirectory(path.join(backend, name), path.join(stagingRoot, 'server', name));
  });
  copyDirectory(path.join(backend, 'application', 'use-cases'), path.join(stagingRoot, 'server', 'use-cases'));
  copyDirectory(path.join(backend, 'application', 'services'), path.join(stagingRoot, 'server', 'services'));
  fs.mkdirSync(path.join(stagingRoot, 'server', 'composition'));
  fs.readdirSync(path.join(backend, 'composition'), { withFileTypes: true })
    .filter(entry => entry.isFile() && !/-module-manifest\.js$/.test(entry.name))
    .forEach(entry => fs.copyFileSync(
      path.join(backend, 'composition', entry.name),
      path.join(stagingRoot, 'server', 'composition', entry.name)
    ));
  copyDirectory(path.join(sourceProject, 'src', 'client'), path.join(stagingRoot, 'www'));
  writeReleaseMetadata(sourceProject, stagingRoot);
}

function removeGeneratedPath(target, workRoot) {
  const resolved = path.resolve(target);
  if (resolved !== workRoot && !resolved.startsWith(workRoot + path.sep)) throw new Error('Löschziel verlässt den erzeugten Build-Arbeitsordner.');
  if (fs.existsSync(target)) removeBuildPath('michasecke', target);
}

function restorePreviousBuild(target, backup) {
  if (fs.existsSync(target) || !fs.existsSync(backup)) return;
  fs.renameSync(backup, target);
}

function synchronize(options) {
  const sourceRoot = path.resolve(options.sourceRoot || projectRoot);
  const target = path.resolve(options.target);
  const verifier = options.verifier || verifyBuild;
  const parent = path.dirname(target);
  const workParent = path.resolve(options.workRoot || parent);
  if (workParent === target || workParent.startsWith(target + path.sep)) throw new Error('Build-Arbeitsordner liegt im Ziel.');
  if (fs.statSync(workParent).dev !== fs.statSync(parent).dev) throw new Error('Build-Arbeitsordner liegt auf einem anderen Dateisystem.');
  const workRoot = fs.mkdtempSync(path.join(workParent, '.michasecke-build-'));
  const staging = path.join(workRoot, 'candidate');
  const backup = path.join(workRoot, 'previous-dist');
  try {
    copyApplication(sourceRoot, staging);
    verifier(staging);
    if (fs.existsSync(target)) fs.renameSync(target, backup);
    try {
      fs.renameSync(staging, target);
    } catch (error) {
      restorePreviousBuild(target, backup);
      throw error;
    }
    try {
      removeGeneratedPath(backup, workRoot);
    } catch (error) {
      throw new Error(`Neuer Build erstellt; alte Sicherung konnte nicht gelöscht werden: ${error.message}`);
    }
    return target;
  } finally {
    removeGeneratedPath(staging, workRoot);
    restorePreviousBuild(target, backup);
    // Preserve a backup if rollback itself failed, so recovery remains possible.
    if (!fs.existsSync(backup)) removeGeneratedPath(workRoot, workRoot);
  }
}

function run() {
  if (process.argv.length > 2) throw new Error('Der Buildzielpfad ist verbindlich auf dist/ begrenzt.');
  if (fs.existsSync(buildRoot) && fs.lstatSync(buildRoot).isSymbolicLink()) throw new Error('Build-Arbeitsordner darf kein Link sein.');
  fs.mkdirSync(buildRoot, { recursive: true });
  const result = synchronize({ sourceRoot: projectRoot, target: distRoot, workRoot: buildRoot });
  const count = verifyBuild(result);
  console.log(`FTP-Auslieferungsstand atomar aktualisiert: ${result} (${count} Textdateien)`);
}

if (require.main === module) {
  try {
    run();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { synchronize, copyApplication };
