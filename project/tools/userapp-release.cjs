'use strict';

// Prüft und baut eine UserApp und stellt sie nur bei ausdrücklichem Aufruf bereit.
// prepare() ist die gemeinsame Buildlogik; sie nutzt auch userapp-release-assets.cjs für die GitHub-Release-Dateien.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, execSync } = require('node:child_process');
const { publish } = require('./userapp-publish.cjs');
const { removeBuildPath } = require('./testing/paths.cjs');
const repository = path.resolve(__dirname, '../..');
const definitions = {
  'hall-of-games': { name: 'Hall of Games', config: 'src/backend/app.config' },
  'michasecke': { name: 'Michasecke', config: 'config/app.config' },
  'only-men': { name: 'OnlyMen', config: 'src/backend/app.config' },
  // MischWerk baut seinen Uploadstand mit createDelivery aus seinem prepare-upload.cjs; die lokale Bereitstellung
  // bleibt dort (npm run prepare:upload -- --approve).
  'mischwerk': { name: 'MischWerk', config: 'userapp/app/app.config', package: 'userapp' }
};
const AREAS = Object.keys(definitions);
// Einheitliche Prüfung aller UserApps vor der Bereitstellung (gemeinsames Testmodell, project/docs/ENTWICKLUNG.md).
const CHECKS = ['check:structure', 'check:dist', 'test:all'];

function versionOf(area) {
  const definition = definitions[area];
  const areaRoot = path.join(repository, 'project', area);
  const packageRoot = path.join(areaRoot, definition.package ?? '');
  const config = fs.readFileSync(path.join(areaRoot, definition.config), 'utf8');
  const versions = [...config.matchAll(/^appVersion\s*=\s*([^\s]+)\s*$/gm)];
  const pkg = JSON.parse(fs.readFileSync(path.join(packageRoot, 'package.json'), 'utf8'));
  if (versions.length !== 1 || pkg.version !== versions[0][1] || !Number.isSafeInteger(pkg.buildNumber) || pkg.buildNumber < 1) {
    throw new Error('Produktversion oder Buildnummer ist nicht eindeutig.');
  }
  return { appName: definition.name, appVersion: versions[0][1], buildNumber: pkg.buildNumber };
}

// Baut den Uploadstand. productive verweigert synthetische Empfängerdaten (Hall of Games); checks sind npm-Skripte,
// die nach dem Build laufen. Liefert den Uploadordner und die Freigabeangaben.
function prepare(area, { productive = true, checks = CHECKS } = {}) {
  const definition = definitions[area];
  if (!definition) throw new Error(`Unbekannte UserApp: ${area}`);
  const areaRoot = path.join(repository, 'project', area);
  const packageRoot = path.join(areaRoot, definition.package ?? '');
  const metadata = versionOf(area);
  if (area === 'hall-of-games' && productive) {
    const { loadBugReceiver } = require(path.join(areaRoot, 'tools', 'bug-receiver-config.js'));
    const receiver = loadBugReceiver(areaRoot);
    const example = JSON.parse(fs.readFileSync(path.join(areaRoot, 'tests', 'fixtures', 'bug-receiver.json'), 'utf8'));
    if (receiver.url === String(example.workerUrl).replace(/\/$/, '') || receiver.token === example.submitToken) throw new Error('Synthetische Empfängerdaten dürfen nicht produktiv bereitgestellt werden.');
  }
  const run = script => execSync('npm run ' + script, { cwd: packageRoot, stdio: 'inherit', env: process.env });
  let candidate;
  if (area === 'mischwerk') {
    run('build:backend');
    const { createDelivery } = require(path.join(packageRoot, 'tools', 'build', 'prepare-upload.cjs'));
    candidate = path.join(repository, 'build', area, 'release-upload');
    removeBuildPath(area, candidate);
    for (const [file, bytes] of createDelivery(packageRoot)) {
      const target = path.join(candidate, ...file.split('/'));
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, bytes);
    }
  } else {
    run('build');
    candidate = path.join(repository, 'build', area, 'dist');
  }
  for (const check of checks) run(check);
  return { candidate, metadata };
}

function main(args) {
  const [area, option, outputArg] = args;
  if (!definitions[area] || area === 'mischwerk' || !((option === '--test-root' && outputArg && args.length === 3) || (option === '--publish' && args.length === 2))) {
    throw new Error('Aufruf: node project/tools/userapp-release.cjs <hall-of-games|michasecke|only-men> --test-root <Prüfziel> oder --publish');
  }
  const buildRoot = path.join(repository, 'build', area), candidateRoot = path.join(buildRoot, 'dist');
  let output;
  if (option === '--test-root') {
    output = path.resolve(repository, outputArg);
    if (!output.startsWith(buildRoot + path.sep) || output === candidateRoot || output.startsWith(candidateRoot + path.sep)) throw new Error('Das Prüfziel muss getrennt unter build/<Bereich>/ liegen.');
  } else {
    if (process.platform !== 'win32') throw new Error('Die persönliche Ablage benötigt Windows Known Folders.');
    const documents = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', "[Console]::OutputEncoding=[Text.UTF8Encoding]::new(); [Environment]::GetFolderPath('MyDocuments')"], { encoding: 'utf8', windowsHide: true }).trim();
    if (!documents || !path.isAbsolute(documents)) throw new Error('Windows hat keinen gültigen Dokumente-Ordner geliefert.');
    output = path.join(documents, 'Releases', 'Knuddels User Apps');
  }
  const { candidate, metadata } = prepare(area, { productive: option === '--publish' });
  const result = publish(candidate, output, metadata);
  console.log(`UserApp bereitgestellt: ${result.target}; ${result.fileCount} Dateien, Freigabe ${result.approval}.`);
}

if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch (error) { console.error('UserApp-Bereitstellung fehlgeschlagen: ' + error.message); process.exitCode = 1; }
}
module.exports = { main, prepare, versionOf, AREAS };
