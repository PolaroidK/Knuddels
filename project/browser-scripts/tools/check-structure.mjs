import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { root, buildRoot, distributionEntries, distributionPath, distributionTree, build } from './build.mjs';
import { checkAreaStructure, areaInventory } from '../../tools/check-area-structure.cjs';

// Strukturprüfung der Bereichswurzel project/browser-scripts/: der gemeinsame Teil (Wurzeleinträge nach
// file_catalog.product_root, keine README-/AGENTS-/Regeldateien, Pflichtdateien, Ausgaben nur unter
// build/browser-scripts/, Linkziele) über project/tools/check-area-structure.cjs, danach die Verträge dieses Bereichs.
// Stammdateien und Workflows prüft die zentrale Stammprüfung des Repositorys.
const findings = checkAreaStructure('browser-scripts', {
  allowedRoot: ['UEBERBLICK.md', 'CHANGELOG.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md', 'licenses', 'docs', 'assets', 'contracts', 'src',
    'tests', 'tools', 'dist', 'testplan.json', 'package.json', 'package-lock.json', 'node_modules', '.gitignore'],
  required: ['UEBERBLICK.md', 'CHANGELOG.md', 'package.json', 'package-lock.json', 'testplan.json', 'tools/build.mjs', 'src/Warntexts_default.json',
    'src/settings.example.json', 'assets/browser-scripts-header.png', 'assets/forum-icon.png', 'docs/ENTWICKLUNG.md', 'docs/BEDIENUNG.md',
    'docs/VORSCHAU.md', 'docs/RELEASE_NOTES.md'],
});
assert.deepEqual(findings, [], 'Strukturprüfung project/browser-scripts fehlgeschlagen: ' + findings.join('; '));
const inventory = areaInventory(root);
// Versionierte Bilder sind ausschließlich Produktressourcen oder eingebettete aktuelle Vorschauen.
const documents = inventory.filter(file => /\.md$/.test(file)).map(file => readFileSync(join(root, file), 'utf8')).join('\n');
for (const file of inventory) {
  if (/\.(?:png|jpe?g|gif|webp|bmp)$/i.test(file) && !file.startsWith('assets/'))
    assert(file.startsWith('docs/screenshots/') && new RegExp('(?:!\\[[^\\]]*\\]\\([^)]*|<img\\b[^>]*\\bsrc="[^"]*)' + file.split('/').at(-1).replaceAll('.', '\\.') + '[)"]').test(documents), 'Bild ohne aktuelle Verwendung in der Dokumentation: ' + file);
  assert(!/(?:^|\/)(?:results?|failure|final-review|test-?report)[^/]*\.(?:json|html|txt|xml)$|\.(?:log|trx|tap)$/i.test(file), 'Prüfbericht oder Testprotokoll im Projektbestand: ' + file);
}
// Der Build bildet seinen Ausgabeort build/browser-scripts/ im Repository-Stamm.
assert.equal(buildRoot, join(root, '..', '..', 'build', 'browser-scripts'));

// Vertrag der versionierten dist/: genau die registrierten Scripts, byteweise gleich dem Neubau.
assert.deepEqual(distributionTree(join(root, 'dist')), {
  files: distributionEntries.map(entry => entry.path).sort(),
  directories: [...new Set(distributionEntries.map(entry => entry.category))].sort()
});
for (const entry of distributionEntries) assert(inventory.includes('dist/' + entry.path), 'Installierbares Script ist nicht versioniert: dist/' + entry.path);
const config = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
assert.equal(config.userscriptNamespace, 'de.solvex.browserscripts');
for (const { name, version: declaredVersion } of distributionEntries) {
  const source = readFileSync(join(root, 'src', name), 'utf8');
  const version = source.match(/^\/\/ @version\s+(\S+)/m)?.[1];
  assert.match(version ?? '', /^\d+\.\d+$/, name + ': öffentliche Version muss X.X sein.');
  assert.equal(version, declaredVersion);
  assert.equal(source.match(/^\/\/ @namespace\s+(\S+)/m)?.[1], config.userscriptNamespace);
  assert.match(source, /^\/\/ @updateURL\s+none$/m);
  assert.match(source, /^\/\/ @downloadURL\s+none$/m);
  // Der Namespace ist eine stabile Scriptidentität; alle Repository-Verweise zeigen auf PolaroidK/Knuddels.
  assert(!/Windows-BrowserScripts|BerlinAlexK93/i.test(source), name + ': Verweis auf das frühere Repository oder Konto.');
}
const settings = JSON.parse(readFileSync(join(root, 'src/settings.example.json'), 'utf8'));
assert(!settings.deeplAPIKey, 'Persönlicher API-Schlüssel im Einstellungsbeispiel.');
build({ check: true });
const delivered = readFileSync(distributionPath('extended_admincall.js'), 'utf8');
assert(!delivered.includes('Windows-Browser-Scripts-Changelog') && !delivered.includes('changeLogUri'), 'Öffentlicher Changelog-Abruf ist noch enthalten.');
console.log('Bereichsstruktur, Überblick-Links, Script-Versionen und dist/-Vertrag geprüft.');
