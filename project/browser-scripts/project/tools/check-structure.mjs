import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { root, buildRoot, distributionEntries, distributionPath, distributionTree, build } from '../build.mjs';

// Strukturprüfung der Bereichswurzel project/browser-scripts/. Stammdateien (README, AGENTS,
// Regeldatei, Workflows) prüft die zentrale Stammprüfung des Repositories, nicht dieser Bereich.
const allowedRootEntries = new Set(['UEBERBLICK.md', 'project', 'dist', 'CHANGELOG.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md',
  'SECURITY.md', '.gitignore', '.gitattributes', '.editorconfig', 'global.json', 'NuGet.Config']);
const allowedRootEntry = name => allowedRootEntries.has(name) || /^[^/]+\.cmd$/i.test(name);
readdirSync(root).forEach(name => assert(allowedRootEntry(name), 'Unerwarteter Eintrag in der Bereichswurzel: ' + name));

// git wird in der Bereichswurzel aufgerufen und liefert bereichsrelative Pfade.
const git = args => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
const tracked = git(['ls-files', '-z']);
const untracked = git(['ls-files', '--others', '--exclude-standard', '-z']);
const ignored = git(['ls-files', '--others', '--ignored', '--exclude-standard', '--directory', '-z']);
const inventory = [...tracked, ...untracked].filter(file => existsSync(join(root, file)));
inventory.forEach(file => assert(allowedRootEntry(file.split('/')[0]), 'Unerwarteter Bereichspfad: ' + file));

// Keine bereichseigenen README-, AGENTS-, Regel- oder GitHub-Dateien; der Überblick heißt UEBERBLICK.md.
for (const file of inventory) {
  assert(!/(?:^|\/)README(?:\.[^/]+)?$/i.test(file), 'README im Bereich: ' + file);
  assert(!/(?:^|\/)AGENTS(?:\.[^/]+)?\.md$/i.test(file), 'AGENTS-Datei im Bereich: ' + file);
  assert(!/(?:^|\/)agents?-rules\.json$/i.test(file), 'Regeldatei im Bereich: ' + file);
  assert(!/(?:^|\/)\.github(?:\/|$)/.test(file), '.github im Bereich: ' + file);
}
for (const required of ['UEBERBLICK.md', 'project/package.json', 'project/package-lock.json', 'project/build.mjs', 'project/src/changelog.html',
  'project/src/Warntexts_default.json', 'project/src/settings.example.json', 'project/assets/browser-scripts-header.png', 'project/assets/forum-icon.png',
  'project/docs/ENTWICKLUNG.md', 'project/docs/BEDIENUNG.md', 'project/docs/VORSCHAU.md', 'project/docs/RELEASE_NOTES.md']) {
  assert(inventory.includes(required), 'Pflichtdatei des Bereichs fehlt: ' + required);
}

// Alle relativen Linkziele des Überblicks existieren und gehören zum Bestand.
for (const match of readFileSync(join(root, 'UEBERBLICK.md'), 'utf8').matchAll(/(?:\]\(|src=")([^"\s)#]+)(?:#[^\s)]*)?[)"]/g)) {
  const target = match[1];
  if (/^(?:https?:|mailto:|data:)/.test(target)) continue;
  if (target === '../../README.md') {
    assert(existsSync(join(root, target)) && git(['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', target]).length > 0, 'Stamm-README fehlt oder ist ignoriert.');
    continue;
  }
  assert(!target.startsWith('/') && !target.split('/').includes('..'), 'Überblick-Ziel außerhalb des Bereichs: ' + target);
  assert(existsSync(join(root, target)), 'Überblick-Ziel fehlt: ' + target);
  assert(inventory.includes(target), 'Überblick-Ziel ist nicht im Projektbestand: ' + target);
}
// Versionierte Bilder sind ausschließlich Produktressourcen oder eingebettete aktuelle Vorschauen.
const documents = inventory.filter(file => /\.md$/.test(file)).map(file => readFileSync(join(root, file), 'utf8')).join('\n');
for (const file of inventory) {
  if (/\.(?:png|jpe?g|gif|webp|bmp)$/i.test(file) && !file.startsWith('project/assets/'))
    assert(file.startsWith('project/docs/screenshots/') && new RegExp('(?:!\\[[^\\]]*\\]\\([^)]*|<img\\b[^>]*\\bsrc="[^"]*)' + file.split('/').at(-1).replaceAll('.', '\\.') + '[)"]').test(documents), 'Bild ohne aktuelle Verwendung in der Dokumentation: ' + file);
  assert(!/(?:^|\/)(?:results?|failure|final-review|test-?report)[^/]*\.(?:json|html|txt|xml)$|\.(?:log|trx|tap)$/i.test(file), 'Prüfbericht oder Testprotokoll im Projektbestand: ' + file);
}
// Temporäre Ausgaben liegen ausschließlich unter build/browser-scripts/ im Repository-Stamm;
// der einzige werkzeugeigene Ort im Bereich ist project/node_modules/.
assert(!existsSync(join(root, 'build')), 'Ausgaben außerhalb von build/browser-scripts/: project/browser-scripts/build');
assert.deepEqual(ignored.filter(file => !file.startsWith('project/node_modules/')), [], 'Ignorierte Ausgaben im Bereich statt unter build/browser-scripts/.');
assert.equal(buildRoot, join(root, '..', '..', 'build', 'browser-scripts'));

// Vertrag der versionierten dist/: genau die registrierten Scripts, byteweise gleich dem Neubau.
assert.deepEqual(distributionTree(join(root, 'dist')), {
  files: distributionEntries.map(entry => entry.path).sort(),
  directories: [...new Set(distributionEntries.map(entry => entry.category))].sort()
});
for (const entry of distributionEntries) assert(inventory.includes('dist/' + entry.path), 'Installierbares Script ist nicht versioniert: dist/' + entry.path);
const config = JSON.parse(readFileSync(join(root, 'project/package.json'), 'utf8'));
assert.equal(config.userscriptNamespace, 'de.solvex.browserscripts');
for (const { name, version: declaredVersion } of distributionEntries) {
  const source = readFileSync(join(root, 'project/src', name), 'utf8');
  const version = source.match(/^\/\/ @version\s+(\S+)/m)?.[1];
  assert.match(version ?? '', /^\d+\.\d+$/, name + ': öffentliche Version muss X.X sein.');
  assert.equal(version, declaredVersion);
  assert.equal(source.match(/^\/\/ @namespace\s+(\S+)/m)?.[1], config.userscriptNamespace);
  assert.match(source, /^\/\/ @updateURL\s+none$/m);
  assert.match(source, /^\/\/ @downloadURL\s+none$/m);
  // Der Namespace ist eine stabile Scriptidentität; alle Repository-Verweise zeigen auf PolaroidK/Knuddels.
  assert(!/Windows-BrowserScripts|BerlinAlexK93/i.test(source), name + ': Verweis auf das frühere Repository oder Konto.');
}
const settings = JSON.parse(readFileSync(join(root, 'project/src/settings.example.json'), 'utf8'));
assert(!settings.deeplAPIKey, 'Persönlicher API-Schlüssel im Einstellungsbeispiel.');
build({ check: true });
const delivered = readFileSync(distributionPath('extended_admincall.js'), 'utf8');
assert(!delivered.includes('Windows-Browser-Scripts-Changelog') && !delivered.includes('changeLogUri'), 'Öffentlicher Changelog-Abruf ist noch enthalten.');
console.log('Bereichsstruktur, Überblick-Links, Script-Versionen, dist/-Vertrag und eingebetteter lokaler Changelog geprüft.');
