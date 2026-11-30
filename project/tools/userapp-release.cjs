'use strict';

// Prüft und baut eine UserApp und stellt sie nur bei ausdrücklichem Aufruf bereit.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { publish } = require('./userapp-publish.cjs');
const repository = path.resolve(__dirname, '../..');
const definitions = {
  'hall-of-games': { name: 'Hall of Games', config: 'src/backend/app.config', checks: [['checkArchitecture.js'], ['runTests.js', '--build'], ['runTests.js'], ['runTests.js', '--acceptance']] },
  'michasecke': { name: 'Michasecke', config: 'config/app.config', checks: [['check-structure.js'], ['check-syntax.js'], ['check-powershell-syntax.js'], ['audit-architecture.js'], ['check-dist.js'], ['run-unit-tests.js']] },
  'only-men': { name: 'OnlyMen', config: 'src/backend/app.config', checks: [['checkStructure.js'], ['testBuildLineEndings.js'], ['testBehavior.js'], ['auditKnuddelsPlatform.js'], ['testPlatformClient.js'], ['testChannelConnection.js'], ['testVersionedUpdates.js']] }
};

function main(args) {
  const [area, option, outputArg] = args;
  const definition = definitions[area];
  if (!definition || !((option === '--test-root' && outputArg && args.length === 3) || (option === '--publish' && args.length === 2))) {
    throw new Error('Aufruf: node project/tools/userapp-release.cjs <hall-of-games|michasecke|only-men> --test-root <Prüfziel> oder --publish');
  }
  const areaRoot = path.join(repository, 'project', area), projectRoot = path.join(areaRoot, 'project');
  const buildRoot = path.join(repository, 'build', area), candidate = path.join(buildRoot, 'dist');
  let output;
  if (option === '--test-root') {
    output = path.resolve(repository, outputArg);
    if (!output.startsWith(buildRoot + path.sep) || output === candidate || output.startsWith(candidate + path.sep)) throw new Error('Das Prüfziel muss getrennt unter build/<Bereich>/ liegen.');
  } else {
    if (process.platform !== 'win32') throw new Error('Die persönliche Ablage benötigt Windows Known Folders.');
    const documents = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', "[Console]::OutputEncoding=[Text.UTF8Encoding]::new(); [Environment]::GetFolderPath('MyDocuments')"], { encoding: 'utf8', windowsHide: true }).trim();
    if (!documents || !path.isAbsolute(documents)) throw new Error('Windows hat keinen gültigen Dokumente-Ordner geliefert.');
    output = path.join(documents, 'Releases', 'Knuddels User Apps');
  }
  if (area === 'hall-of-games' && option === '--publish') {
    const { loadBugReceiver } = require(path.join(projectRoot, 'tools', 'bugReceiverConfig.js'));
    const receiver = loadBugReceiver(areaRoot);
    const example = JSON.parse(fs.readFileSync(path.join(projectRoot, 'config', 'bug-receiver.example.json'), 'utf8'));
    if (receiver.url === String(example.workerUrl).replace(/\/$/, '') || receiver.token === example.submitToken) throw new Error('Synthetische Empfängerdaten dürfen nicht produktiv bereitgestellt werden.');
  }
  const config = fs.readFileSync(path.join(projectRoot, definition.config), 'utf8');
  const versions = [...config.matchAll(/^appVersion\s*=\s*([^\s]+)\s*$/gm)];
  const pkg = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
  if (versions.length !== 1 || pkg.version !== versions[0][1] + '.0' || !Number.isSafeInteger(pkg.buildNumber) || pkg.buildNumber < 1) throw new Error('Produktversion oder Buildnummer ist nicht eindeutig.');
  const builder = area === 'michasecke' ? 'sync-upload.js' : 'buildDist.js';
  const run = command => execFileSync(process.execPath, [path.join(projectRoot, 'tools', command[0]), ...command.slice(1)], { cwd: areaRoot, stdio: 'inherit', env: process.env });
  run([builder]);
  for (const check of definition.checks) run(check);
  const result = publish(candidate, output, { appName: definition.name, appVersion: versions[0][1], buildNumber: pkg.buildNumber });
  console.log(`UserApp bereitgestellt: ${result.target}; ${result.fileCount} Dateien, Freigabe ${result.approval}.`);
}

if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch (error) { console.error('UserApp-Bereitstellung fehlgeschlagen: ' + error.message); process.exitCode = 1; }
}
module.exports = { main };
