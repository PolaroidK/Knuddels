'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function releaseIdentity(sourceProject) {
  const pkg = JSON.parse(fs.readFileSync(path.join(sourceProject, 'package.json'), 'utf8'));
  const metadata = fs.readFileSync(path.join(sourceProject, 'config/app.config'), 'utf8');
  const versions = [...metadata.matchAll(/^appVersion\s*=\s*([^\r\n]+)$/gm)];
  const version = versions.length === 1 ? versions[0][1].trim() : '';
  if (version.length > 32 || !/^[1-9][0-9]*\.(0|[1-9][0-9]*)$/.test(version) || pkg.version !== version + '.0') {
    throw new Error('App- und npm-Version müssen dieselbe öffentliche Version X.X führen.');
  }
  if (!Number.isSafeInteger(pkg.buildNumber) || pkg.buildNumber < 1) throw new Error('Positive eigene Buildnummer fehlt.');
  const running = vm.runInNewContext(fs.readFileSync(path.join(sourceProject, 'src/backend/config.js'), 'utf8') + ';config;', {}, { timeout: 100 });
  if (running.version !== version || running.buildNumber !== pkg.buildNumber) throw new Error('Laufzeitversion und Buildnummer weichen ab.');
  if (!/^autoUpdate\s*=\s*false\s*$/m.test(metadata) || (metadata.match(/^autoUpdate\s*=/gm) || []).length !== 1) {
    throw new Error('Plattform-Autoupdates müssen ausdrücklich deaktiviert sein.');
  }
  if (!metadata.includes('Eigene Buildnummer: ' + pkg.buildNumber + ' ')) throw new Error('Buildnummer-Kommentar weicht ab.');
  return { schema: 1, version, buildNumber: pkg.buildNumber };
}

function inventory(root, directory = root) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(directory, entry.name);
    if (entry.isSymbolicLink()) throw new Error('Verknüpfung im Auslieferungsstand.');
    return entry.isDirectory() ? inventory(root, file) : [path.relative(root, file).replace(/\\/g, '/')];
  });
}

function writeReleaseMetadata(sourceProject, candidate) {
  const release = releaseIdentity(sourceProject), descriptor = 'server/release-metadata.js';
  const files = inventory(candidate).concat(descriptor).sort(), groups = new Map();
  for (const file of files) {
    const directory = path.posix.dirname(file), name = path.posix.basename(file);
    if (!groups.has(directory)) groups.set(directory, []);
    groups.get(directory).push(name);
  }
  release.fileGroups = [...groups];
  const script = '// Erzeugte reine Versions- und Dateimetadaten.\nMichaseckeReleaseProbe(' + JSON.stringify(release) + ');\n';
  if (script.length >= 9500) throw new Error('Versionsinventar überschreitet die Dateigrößengrenze.');
  fs.writeFileSync(path.join(candidate, descriptor), script);
}

module.exports = { releaseIdentity, writeReleaseMetadata };
