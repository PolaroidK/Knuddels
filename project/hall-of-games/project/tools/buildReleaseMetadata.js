// Erzeugt kleine reine Datenproben für den versionsgesteuerten App-Neustart.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function releaseIdentity(root) {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'project/package.json'), 'utf8'));
  const app = fs.readFileSync(path.join(root, 'project/src/backend/app.config'), 'utf8');
  const matches = [...app.matchAll(/^appVersion\s*=\s*([^\r\n]+)$/gm)];
  const version = matches.length === 1 ? matches[0][1].trim() : '';
  if (version.length > 32 || !/^[1-9][0-9]*\.(0|[1-9][0-9]*)$/.test(version) || pkg.version !== version + '.0') throw new Error('App- und npm-Version müssen X.X beziehungsweise X.X.0 führen.');
  if (!Number.isSafeInteger(pkg.buildNumber) || pkg.buildNumber < 1) throw new Error('Positive eigene Buildnummer fehlt.');
  if (!/^autoUpdate\s*=\s*false\s*$/m.test(app) || (app.match(/^autoUpdate\s*=/gm) || []).length !== 1) throw new Error('Plattform-Autoupdates müssen deaktiviert sein.');
  if (!app.includes('Eigene Buildnummer: ' + pkg.buildNumber + ' ')) throw new Error('Buildnummer-Kommentar weicht ab.');
  const identity = vm.runInNewContext(fs.readFileSync(path.join(root, 'project/src/backend/core/HogNamespace.js'), 'utf8') + ';({version:HOG.version,buildNumber:HOG.buildNumber});', {}, { timeout: 100 });
  if (identity.version !== version || identity.buildNumber !== pkg.buildNumber) throw new Error('Laufzeitversion und Buildnummer weichen ab.');
  return { version, buildNumber: pkg.buildNumber };
}

function fileList(root, directory = root) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(directory, entry.name);
    if (entry.isSymbolicLink()) throw new Error('Verknüpfung im Auslieferungsstand.');
    return entry.isDirectory() ? fileList(root, file) : [path.relative(root, file).replace(/\\/g, '/')];
  }).sort();
}

function groupParts(files) {
  const parts = [], current = [];
  for (const file of files) {
    const directory = path.posix.dirname(file), name = path.posix.basename(file);
    let group = current.at(-1);
    if (!group || group[0] !== directory) { group = [directory, []]; current.push(group); }
    group[1].push(name);
    if (JSON.stringify(current).length <= 7500) continue;
    group[1].pop(); if (!group[1].length) current.pop();
    if (!current.length) throw new Error('Dateiname ist zu groß für das Versionsinventar.');
    parts.push(current.splice(0)); current.push([directory, [name]]);
  }
  if (current.length) parts.push(current);
  return parts;
}

function writeScript(target, relative, value) {
  const content = '// Erzeugte reine Versions- und Dateimetadaten.\nHogReleaseProbe(' + JSON.stringify(value) + ');\n';
  if (content.length >= 9500) throw new Error('Versionsmetadaten überschreiten die Dateigrößengrenze.');
  const file = path.join(target, relative); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, content);
}

function writeReleaseMetadata(root, target) {
  const identity = releaseIdentity(root), descriptor = 'server/core/HogReleaseMetadata.js';
  const base = fileList(target).concat(descriptor), partPath = index => 'server/release-files/part-' + (index + 1) + '.js';
  let count = 1, groups;
  for (let attempt = 0; attempt < 20; attempt++) {
    groups = groupParts(base.concat(Array.from({ length: count }, (_, i) => partPath(i))).sort());
    if (groups.length === count) break;
    count = groups.length;
    if (attempt === 19) throw new Error('Dateiinventar stabilisiert sich nicht.');
  }
  if (count > 256) throw new Error('Dateiinventar benötigt zu viele Metadatendateien.');
  writeScript(target, descriptor, { schema: 1, kind: 'release', ...identity, parts: groups.map((_, i) => partPath(i)) });
  groups.forEach((fileGroups, i) => writeScript(target, partPath(i), { schema: 1, kind: 'files', ...identity, part: i + 1, fileGroups }));
  return count;
}

module.exports = { releaseIdentity, groupParts, writeReleaseMetadata };
