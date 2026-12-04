'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const APPLICATION = 'michasecke';
const SCHEMA_VERSION = 1;

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const fullPath = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(fullPath) : [fullPath];
  });
}

function isSafeRelativePath(value) {
  return typeof value === 'string' && value.length > 0 && !value.includes('\\') &&
    !value.startsWith('/') && !value.includes('//') && !/(^|\/)\.\.?($|\/)/.test(value);
}

function fileHash(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function createManifest(sourceDirectory) {
  const sourceRoot = path.resolve(sourceDirectory);
  const files = walk(sourceRoot).map(filePath => {
    const relativePath = path.relative(sourceRoot, filePath).replace(/\\/g, '/');
    if (!isSafeRelativePath(relativePath)) throw new Error(`Unsicherer Uploadpfad: ${relativePath}`);
    return { path: relativePath, sha256: fileHash(filePath), size: fs.statSync(filePath).size };
  }).sort((left, right) => left.path.localeCompare(right.path));
  if (!files.length) throw new Error('Der Uploadstand enthält keine Dateien.');
  return { schemaVersion: SCHEMA_VERSION, application: APPLICATION, files: files };
}

function validateManifest(manifest) {
  if (!manifest || manifest.schemaVersion !== SCHEMA_VERSION || manifest.application !== APPLICATION || !Array.isArray(manifest.files)) {
    return { valid: false, reason: 'Remote-Manifest fehlt oder besitzt einen unbekannten Vertrag.' };
  }
  const paths = new Set();
  for (const file of manifest.files) {
    const validFile = file && isSafeRelativePath(file.path) && /^[a-f0-9]{64}$/.test(file.sha256) &&
      Number.isSafeInteger(file.size) && file.size >= 0 && !paths.has(file.path);
    if (!validFile) return { valid: false, reason: 'Remote-Manifest enthält ungültige oder doppelte Dateieinträge.' };
    paths.add(file.path);
  }
  return { valid: true, reason: '' };
}

function deploymentPriority(filePath) {
  if (filePath === 'app.config') return 4;
  if (filePath === 'main.js') return 3;
  if (filePath === 'www/index.html' || filePath.startsWith('server/composition/') ||
      /(?:manifest|registry|loader|bootstrap)\.js$/i.test(filePath)) return 2;
  return 1;
}

function sortUploads(paths) {
  return paths.slice().sort((left, right) => deploymentPriority(left) - deploymentPriority(right) || left.localeCompare(right));
}

function createDeployPlan(currentManifest, remoteManifest, forceFull) {
  const validation = validateManifest(remoteManifest);
  if (forceFull || !validation.valid) {
    return {
      mode: 'full',
      reason: forceFull ? 'Vollständiger Upload wurde ausdrücklich angefordert.' : validation.reason,
      uploadPaths: sortUploads(currentManifest.files.map(file => file.path)),
      deletePaths: []
    };
  }
  const currentFiles = new Map(currentManifest.files.map(file => [file.path, file]));
  const remoteFiles = new Map(remoteManifest.files.map(file => [file.path, file]));
  const uploadPaths = currentManifest.files.filter(file => {
    const remoteFile = remoteFiles.get(file.path);
    return !remoteFile || remoteFile.sha256 !== file.sha256 || remoteFile.size !== file.size;
  }).map(file => file.path);
  const deletePaths = remoteManifest.files.filter(file => !currentFiles.has(file.path)).map(file => file.path).sort().reverse();
  return { mode: 'incremental', reason: 'Gültiges Remote-Manifest geladen.', uploadPaths: sortUploads(uploadPaths), deletePaths: deletePaths };
}

function option(argumentsList, name) {
  const index = argumentsList.indexOf(name);
  return index < 0 ? null : argumentsList[index + 1];
}

function run(argumentsList) {
  const sourceDirectory = option(argumentsList, '--source');
  const planPath = option(argumentsList, '--plan');
  const manifestPath = option(argumentsList, '--manifest');
  const remoteManifestPath = option(argumentsList, '--remote-manifest');
  if (!sourceDirectory || !planPath || !manifestPath) throw new Error('Pflichtargumente für den FTP-Deploymentplan fehlen.');
  const currentManifest = createManifest(sourceDirectory);
  let remoteManifest = null;
  if (remoteManifestPath) {
    try { remoteManifest = JSON.parse(fs.readFileSync(remoteManifestPath, 'utf8')); } catch (_) { remoteManifest = null; }
  }
  const plan = createDeployPlan(currentManifest, remoteManifest, argumentsList.includes('--force-full'));
  fs.writeFileSync(manifestPath, JSON.stringify(currentManifest));
  fs.writeFileSync(planPath, JSON.stringify(plan));
  return plan;
}

if (require.main === module) {
  try {
    const plan = run(process.argv.slice(2));
    console.log(`FTP-Plan erstellt: ${plan.mode}, ${plan.uploadPaths.length} Uploads, ${plan.deletePaths.length} Löschungen.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { createManifest, validateManifest, deploymentPriority, createDeployPlan, run };
