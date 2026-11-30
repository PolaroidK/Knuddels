'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const layout = require('./project-layout');

// Erlaubte Einträge der Bereichswurzel project/michasecke nach der Monorepo-Konvention.
const allowedAreaDirectories = new Set(['dist', 'project']);
const allowedAreaFiles = new Set(['UEBERBLICK.md', 'CHANGELOG.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md', 'SECURITY.md',
  '.gitignore', '.gitattributes', '.editorconfig', 'global.json', 'NuGet.Config']);
const allowedProjectDirectories = new Set(['API', 'config', 'src', 'tests', 'tools', 'docs', 'node_modules']);
const allowedProjectFiles = new Set(['package.json', 'package-lock.json']);
const forbiddenAreaNames = [/^readme(?:\..*)?$/i, /^agents(?:\.override)?(?:\..*)?$/i, /^agents?-rules\.json$/i, /^\.github$/i];

function names(directory) {
  return fs.readdirSync(directory, { withFileTypes: true });
}

function git(args, cwd) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8' });
  assert.strictEqual(result.status, 0, `git ${args.join(' ')} fehlgeschlagen: ${result.stderr}`);
  return result.stdout;
}

function areaFiles() {
  // Bereichsrelative Pfade liefert git ls-files nur bei Aufruf in der Bereichswurzel.
  // Vor dem ersten Commit zählen nicht ignorierte Dateien als versionierbarer Bestand.
  const listed = git(['ls-files', '--cached', '--others', '--exclude-standard', '-z'], layout.areaRoot)
    .split('\0').filter(Boolean).map(name => name.replace(/\\/g, '/'));
  return new Set(listed.filter(name => fs.existsSync(path.join(layout.areaRoot, name))));
}

function checkAreaRoot(files) {
  names(layout.areaRoot).forEach(entry => {
    if (entry.isFile() && /^Start-.+\.cmd$/.test(entry.name)) return;
    const allowed = entry.isDirectory() ? allowedAreaDirectories : allowedAreaFiles;
    assert(allowed.has(entry.name), `Unzulässiger Eintrag in der Bereichswurzel project/michasecke: ${entry.name}`);
  });
  names(layout.projectRoot).forEach(entry => {
    assert((entry.isDirectory() ? allowedProjectDirectories : allowedProjectFiles).has(entry.name),
      `Unzulässiger Pfad direkt unter project/michasecke/project/: ${entry.name}`);
  });
  for (const name of files) {
    name.split('/').forEach(part => forbiddenAreaNames.forEach(pattern => assert(!pattern.test(part),
      `README-, AGENTS-, Regeldateien und .github gehören nur in den Repository-Stamm: ${name}`)));
  }
  assert(fs.existsSync(path.join(layout.areaRoot, 'UEBERBLICK.md')), 'UEBERBLICK.md fehlt in der Bereichswurzel.');
  ['src/backend/application/use-cases', 'src/backend/application/services', 'src/backend/composition',
    'src/backend/controllers', 'src/backend/domain', 'src/backend/infrastructure', 'src/backend/projections',
    'src/backend/repositories', 'src/backend/transport', 'src/client', 'tests/backend', 'tests/client',
    'tests/contracts', 'tests/integration', 'tools', 'docs', 'config/app.config', 'API'].forEach(relativePath => {
    assert(fs.existsSync(path.join(layout.projectRoot, relativePath)), `Vorgeschriebener Projektpfad fehlt: project/${relativePath}`);
  });
  const apiFiles = names(layout.apiReferenceRoot).map(entry => entry.name).sort();
  assert.deepStrictEqual(apiFiles, ['knuddels-userapp-backend-api.js', 'knuddels-webapp-frontend-api.js'],
    'project/API muss genau die beiden Knuddels-Referenzdateien enthalten; die offiziellen Submodule liegen unter project/api im Stamm.');
}

function checkSharedInputs() {
  ['UserApps/README.md', 'UserApps.wiki/Home.md'].forEach(name => {
    assert(fs.existsSync(path.join(layout.apiSubmoduleRoot, name)),
      `Referenz-Submodul ist nicht initialisiert: project/api/${name}. Im Repository-Stamm git submodule update --init -- project/api ausführen.`);
  });
  ['server.js', 'package.json', 'package-lock.json', 'runtime', 'www'].forEach(name => {
    assert(fs.existsSync(path.join(layout.emulatorRoot, name)), `Gemeinsame Emulator-Laufzeit unvollständig: project/emulator/project/Emulator/${name} fehlt.`);
  });
}

function checkDist(files) {
  const ignored = spawnSync('git', ['check-ignore', '-q', 'project/michasecke/dist/main.js'], { cwd: layout.repositoryRoot });
  assert.strictEqual(ignored.status, 0, 'Der frühere FTP-Stand muss ignoriert sein.');
  const distFiles = [...files].filter(name => name.startsWith('dist/'));
  assert.strictEqual(distFiles.length, 0, 'Der FTP-Stand darf nicht versioniert sein.');
  const head = spawnSync('git', ['rev-parse', '--verify', '--quiet', 'HEAD'], { cwd: layout.repositoryRoot });
  if (head.status === 0) {
    const untracked = git(['ls-files', '--others', '--exclude-standard', '--', 'project'], layout.areaRoot).trim();
    assert.strictEqual(untracked, '', `Pflichtinhalt ist nicht versioniert:\n${untracked}`);
  }
  return distFiles.length;
}

function checkNoOutputsInArea() {
  // Temporäre Ausgaben gehören ausschließlich nach build/michasecke/ im Repository-Stamm.
  ['build', '.local', 'project/Emulator', 'project/build'].forEach(name => {
    assert(!fs.existsSync(path.join(layout.areaRoot, name)), `Ausgabe- oder Altpfad im Bereich gefunden: project/michasecke/${name}`);
  });
  const ignoredEntries = git(['status', '--porcelain', '--ignored', '-z', '--', 'project/michasecke'], layout.repositoryRoot)
    .split('\0').filter(line => line.startsWith('!! ')).map(line => line.slice(3).replace(/\\/g, '/').replace(/\/$/, ''));
  const unexpected = ignoredEntries.filter(name => !/(^|\/)node_modules$/.test(name) && name !== 'project/michasecke/dist');
  assert.deepStrictEqual(unexpected, [], `Ignorierte Rückstände im Bereich: ${unexpected.join(', ')}`);
}

function checkDocumentLinks(files) {
  for (const name of [...files].filter(file => file.endsWith('.md'))) {
    const text = fs.readFileSync(path.join(layout.areaRoot, name), 'utf8');
    for (const match of text.matchAll(/!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)|(?:src|href)="([^"]+)"/g)) {
      const target = (match[1] || match[2]).split('#')[0];
      if (!target || /^(?:\w+:|\/\/)/.test(target)) continue;
      const absolute = path.resolve(layout.areaRoot, path.dirname(name), target);
      assert(fs.existsSync(absolute), `${name}: fehlendes Linkziel ${target}`);
      const relativeToArea = path.relative(layout.areaRoot, absolute).replace(/\\/g, '/');
      if (!relativeToArea.startsWith('..')) {
        assert(files.has(relativeToArea), `${name}: Linkziel ist nicht versioniert: ${target}`);
      }
    }
  }
}

function checkScripts() {
  const packageConfig = JSON.parse(fs.readFileSync(path.join(layout.projectRoot, 'package.json'), 'utf8'));
  ['check:structure', 'check:dist', 'test', 'dev', 'emulator', 'build'].forEach(name => {
    assert(packageConfig.scripts[name], `Pflichtskript fehlt: npm run ${name}`);
  });
  assert(/tools\/start-emulator\.js/.test(packageConfig.scripts.emulator),
    'Der Emulator muss über den geschützten Startadapter gegen dist/ gestartet werden.');
  const emulatorStarter = fs.readFileSync(path.join(layout.projectRoot, 'tools', 'start-emulator.js'), 'utf8');
  assert(/path\.join\(emulatorRoot,\s*'server\.js'\)/.test(emulatorStarter) &&
    /EMULATOR_RUNTIME_DATA_ROOT:\s*dataDirectory/.test(emulatorStarter),
  'Der Startadapter verwendet nicht die gemeinsame Emulator-Laufzeit oder kapselt Laufzeitdaten nicht unter build/michasecke/.');
  const areaIgnore = path.join(layout.areaRoot, '.gitignore');
  if (fs.existsSync(areaIgnore)) {
    assert(!/^\/?dist\/?\s*$/m.test(fs.readFileSync(areaIgnore, 'utf8')), 'Die Ignorierregel liegt im Repository-Stamm.');
  }
}

function checkStructure() {
  const files = areaFiles();
  checkAreaRoot(files);
  checkSharedInputs();
  const distCount = checkDist(files);
  checkNoOutputsInArea();
  checkDocumentLinks(files);
  checkScripts();
  return distCount;
}

if (require.main === module) {
  try {
    const distFiles = checkStructure();
    console.log(`Strukturprüfung erfolgreich: Bereichswurzel project/michasecke (${distFiles} versionierte FTP-Dateien).`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = checkStructure;
