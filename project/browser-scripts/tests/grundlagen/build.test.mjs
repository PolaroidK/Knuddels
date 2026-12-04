import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, copyFileSync, writeFileSync, readFileSync, readdirSync, renameSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { root, buildRoot, buildDirectory, distributionFiles, readDistributionEntries, distributionTree, build } from '../../tools/build.mjs';
import { removeBuildPath } from '../../../tools/testing/paths.cjs';

const removeBuild = target => removeBuildPath('browser-scripts', target);

mkdirSync(buildRoot, { recursive: true });
// Jede Scriptquelle trägt die Produktversion aus package.json als @version.
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const script = (text, name = 'Prüfscript') => `// ==UserScript==\n// @name ${name}\n// @version ${version}\n// ==/UserScript==\n${text}`;
function fixture(t) {
  // Jede Fixture bildet die Bereichslage project/browser-scripts/ nach, damit ihre temporären
  // Ausgaben wie im Repository unter <Fixture>/build/browser-scripts/ entstehen.
  const base = mkdtempSync(join(buildRoot, 'build-contract-'));
  t.after(() => removeBuild(base));
  const directory = join(base, 'project/browser-scripts');
  mkdirSync(join(directory, 'src'), { recursive: true });
  copyFileSync(join(root, 'package.json'), join(directory, 'package.json'));
  for (const file of distributionFiles.filter(name => name.endsWith('.js'))) writeFileSync(join(directory, 'src', file), script('(function() {\nconst text = "Grüße";\n/*__BROWSER_SCRIPTS_MODULES__*/\n})();\n', file));
  mkdirSync(join(directory, 'src/admincall'), { recursive: true });
  writeFileSync(join(directory, 'src/admincall/main.mjs'), "import { buildWarningMacro } from '../warning-format.mjs';\nimport { resources } from './resources.mjs';\n\nconsole.log(buildWarningMacro, resources);\n");
  writeFileSync(join(directory, 'src/admincall/resources.mjs'), "import { createCaseAnalysis } from '../case-analysis.mjs';\n\nexport const resources = { analysis: createCaseAnalysis, standard: /*__BROWSER_SCRIPTS_WARNING_STANDARD__*/ {},\n  base: /*__BROWSER_SCRIPTS_AC_BASE_CSS__*/ \"\", light: /*__BROWSER_SCRIPTS_AC_LIGHT_CSS__*/ \"\", dark: /*__BROWSER_SCRIPTS_AC_DARK_CSS__*/ \"\" };\n");
  for (const folder of ['ems', 'photo', 'forum']) mkdirSync(join(directory, 'src', folder), { recursive: true });
  writeFileSync(join(directory, 'src/ems/main.mjs'), "import { createCaseAnalysis } from '../case-analysis.mjs';\n\nconst styles = /*__BROWSER_SCRIPTS_EMS_CSS__*/ \"\";\nconsole.log(createCaseAnalysis, styles);\n");
  writeFileSync(join(directory, 'src/photo/main.mjs'), 'const styles = /*__BROWSER_SCRIPTS_PHOTO_CSS__*/ "";\nconsole.log(styles);\n');
  writeFileSync(join(directory, 'src/forum/main.mjs'), "import { createForumModel } from '../forum-model.mjs';\n\nconst css = /*__BROWSER_SCRIPTS_FORUM_CSS__*/ \"\", icon = /*__BROWSER_SCRIPTS_FORUM_ICON__*/ \"\";\nconsole.log(createForumModel, css, icon);\n");
  mkdirSync(join(directory, 'assets'), { recursive: true });
  copyFileSync(join(root, 'assets/forum-icon.png'), join(directory, 'assets/forum-icon.png'));
  for (const file of ['Warntexts_default.json', 'warning-format.mjs', 'case-analysis.mjs', 'ac_base.css', 'ac_light.css', 'ac_dark.css', 'ems.css', 'photo.css', 'forum.css', 'forum-model.mjs']) copyFileSync(join(root, 'src', file), join(directory, 'src', file));
  return directory;
}
// Ein aus der Fixture gestarteter Build bezieht den gemeinsamen Pfadhelfer relativ zu project/tools/ der Fixture.
function copySharedPaths(directory) {
  mkdirSync(join(directory, '../tools/testing'), { recursive: true });
  copyFileSync(join(root, '../tools/testing/paths.cjs'), join(directory, '../tools/testing/paths.cjs'));
}
function snapshot(directory) {
  const tree = distributionTree(join(directory, 'dist'));
  return { directories: tree.directories, files: Object.fromEntries(tree.files.map(path => [path, readFileSync(join(directory, 'dist', path)).toString('base64')])) };
}
function faultBuild(directory, fault, args = []) {
  mkdirSync(join(directory, 'tools'), { recursive: true });
  copyFileSync(join(root, 'tools/build.mjs'), join(directory, 'tools/build.mjs'));
  copyFileSync(join(root, 'tools/bundle-modules.mjs'), join(directory, 'tools/bundle-modules.mjs')); copySharedPaths(directory);
  const preload = join(directory, 'fault.cjs'); writeFileSync(preload, fault);
  return spawnSync(process.execPath, ['--require', preload, join(directory, 'tools/build.mjs'), ...args], { encoding: 'utf8' });
}
test('prüft ohne Schreibzugriffe', t => {
  const directory = fixture(t); build({ directory }); const before = snapshot(directory);
  build({ directory, check: true }); assert.deepEqual(snapshot(directory), before);
  writeFileSync(join(directory, 'src/Extended_EMS.js'), script('const text = "Neu"; /*__BROWSER_SCRIPTS_MODULES__*/'));
  assert.throws(() => build({ directory, check: true }), /veraltet/);
  assert.deepEqual(snapshot(directory), before);
});
test('Windows- und Git-Zeilenenden erzeugen dieselben installierbaren Scripts', t => {
  const directory = fixture(t); build({ directory }); const before = snapshot(directory);
  for (const name of [...distributionFiles, 'admincall/main.mjs', 'admincall/resources.mjs', 'ems/main.mjs', 'photo/main.mjs', 'forum/main.mjs', 'Warntexts_default.json', 'warning-format.mjs', 'case-analysis.mjs', 'ac_base.css', 'ac_light.css', 'ac_dark.css', 'ems.css', 'photo.css', 'forum.css', 'forum-model.mjs']) {
    const file = join(directory, 'src', name);
    writeFileSync(file, readFileSync(file, 'utf8').replace(/\r?\n/g, '\r\n'));
  }
  build({ directory, check: true });
  build({ directory }); assert.deepEqual(snapshot(directory), before);
});

test('fehlerhafte Text-, CSS- und Formateingaben ersetzen keinen gültigen Dist-Stand', t => {
  const directory = fixture(t); build({ directory }); const before = snapshot(directory);
  for (const [name, invalid] of [
    ['Warntexts_default.json', '{kaputt'],
    ['ac_base.css', 'body { color: red;'],
    ['ac_light.css', '@import "https://example.invalid";'],
    ['warning-format.mjs', 'const = kaputt;'],
    ['case-analysis.mjs', 'const = kaputt;'],
    ['ems.css', 'body { color: red;'],
    ['photo.css', '@import "https://example.invalid";']
  ]) {
    const path = join(directory, 'src', name), original = readFileSync(path);
    writeFileSync(path, invalid);
    assert.throws(() => build({ directory }));
    assert.deepEqual(snapshot(directory), before);
    writeFileSync(path, original);
  }
});
test('Admincall-Module: fehlende Exporte, Kreise, doppelte Namen und fremde Syntax ersetzen keinen gültigen Stand', t => {
  const directory = fixture(t); build({ directory }); const before = snapshot(directory);
  const path = join(directory, 'src/admincall/resources.mjs'), original = readFileSync(path, 'utf8');
  for (const [invalid, message] of [
    [original.replace('export const resources', 'const resources'), /Unbekannter Export/],
    ["import { start } from './main.mjs';\n" + original, /Zirkuläre/],
    [original + 'export function buildWarningMacro() {}\n', /Doppelter Modulname/],
    ["import fremd from './main.mjs';\n" + original, /Modulsyntax/],
    ["import { weg } from './fehlt.mjs';\n" + original, /ENOENT|no such file/]
  ]) { writeFileSync(path, invalid); assert.throws(() => build({ directory }), message); assert.deepEqual(snapshot(directory), before); }
  writeFileSync(path, original); build({ directory, check: true });
  for (const name of distributionFiles) {
    const path = join(directory, 'src', name), source = readFileSync(path);
    writeFileSync(path, 'const ohneMarkierung = 1;');
    assert.throws(() => build({ directory }), /Modul-Buildmarkierung/); assert.deepEqual(snapshot(directory), before);
    writeFileSync(path, source);
  }
});
test('Forum übernimmt Farben aus führenden Styles und weist ungültige Ressourcen vor Übernahme ab', t => {
  const directory = fixture(t); build({ directory });
  const original = snapshot(directory);
  const cssPath = join(directory, 'src/forum.css');
  const css = readFileSync(cssPath);
  for (const value of ['body {', '@import "https://example.invalid/style.css";', 'body { background: url(https://example.invalid/pixel); }']) {
    writeFileSync(cssPath, value); assert.throws(() => build({ directory }), /CSS/); assert.deepEqual(snapshot(directory), original);
  }
  writeFileSync(cssPath, css);
  const lightPath = join(directory, 'src/ac_light.css');
  writeFileSync(lightPath, readFileSync(lightPath, 'utf8').replace('--ac-calendar-accent: #825cbb;', '--ac-calendar-accent: #654321;'));
  build({ directory });
  const forum = readFileSync(join(directory, 'dist/Knuddels/Extended_Forum.js'), 'utf8');
  assert(forum.includes('--pf-accent: #654321;') && forum.includes('--pf-button: #654321;'));
  const before = snapshot(directory);
  const iconPath = join(directory, 'assets/forum-icon.png'), icon = readFileSync(iconPath);
  assert(forum.includes('data:image/png;base64,' + icon.toString('base64')), 'Das echte PNG ist vollständig eingebettet.');
  for (const invalid of [Buffer.from('<svg/>'), Buffer.concat([icon, Buffer.alloc(65536)])]) {
    writeFileSync(iconPath, invalid); assert.throws(() => build({ directory }), /Forum-PNG/); assert.deepEqual(snapshot(directory), before);
  }
  writeFileSync(iconPath, icon);
  const source = join(directory, 'src/forum/main.mjs'); writeFileSync(source, 'const css = "";');
  assert.throws(() => build({ directory }), /Ressourcen-Buildmarkierung/); assert.deepEqual(snapshot(directory), before);
});

test('ungültiges Script und fremde Dist-Datei erhalten die Auslieferung', t => {
  const directory = fixture(t); build({ directory }); const before = snapshot(directory);
  writeFileSync(join(directory, 'src/Extended_EMS.js'), 'const = kaputt; /*__BROWSER_SCRIPTS_MODULES__*/');
  assert.throws(() => build({ directory }), /Syntax/); assert.deepEqual(snapshot(directory), before);
  writeFileSync(join(directory, 'src/Extended_EMS.js'), script('const text = "Okay"; /*__BROWSER_SCRIPTS_MODULES__*/'));
  writeFileSync(join(directory, 'dist/fremd.txt'), 'Fremde Datei erhalten');
  assert.throws(() => build({ directory }), /Unerwartete/); assert.equal(readFileSync(join(directory, 'dist/fremd.txt'), 'utf8'), 'Fremde Datei erhalten');
});
test('Kopierfehler während der Übernahme stellt die bisherigen Dateien wieder her', t => {
  const directory = fixture(t); build({ directory }); const before = snapshot(directory);
  for (const name of distributionFiles.filter(file => file.endsWith('.js') && file !== 'extended_admincall.js')) writeFileSync(join(directory, 'src', name), script('const text = "Neuer Stand"; /*__BROWSER_SCRIPTS_MODULES__*/'));
  mkdirSync(join(directory, 'tools'), { recursive: true });
  copyFileSync(join(root, 'tools/build.mjs'), join(directory, 'tools/build.mjs'));
  copyFileSync(join(root, 'tools/bundle-modules.mjs'), join(directory, 'tools/bundle-modules.mjs')); copySharedPaths(directory);
  const preload = join(directory, 'fault.cjs');
  writeFileSync(preload, "const fs=require('fs'),path=require('path');const rename=fs.renameSync;fs.renameSync=function(a,b){if(path.basename(String(a))==='next')throw Error('Testfehler');return rename(a,b)};");
  const result = spawnSync(process.execPath, ['--require', preload, join(directory, 'tools/build.mjs')], { encoding: 'utf8' });
  assert.notEqual(result.status, 0); assert.deepEqual(snapshot(directory), before);
  assert.equal(readdirSync(buildDirectory(directory)).filter(name => name.startsWith('browser-dist-')).length, 0);
});

test('ein zusätzliches registriertes Script wird mitgebaut und geprüft', t => {
  const directory = fixture(t); build({ directory }); const before = snapshot(directory);
  const name = 'Further_Script.js';
  const source = '// ==UserScript==\n// @name Prüfscript\n// @namespace fixture\n// @version ' + version + '\n// ==/UserScript==\nconst text = "Grüße";\n';
  writeFileSync(join(directory, 'src', name), source);
  assert.throws(() => build({ directory }), /Nicht registrierte Scriptquellen/);
  assert.deepEqual(snapshot(directory), before);
  const manifestPath = join(directory, 'package.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  manifest.userscriptCategories[name] = 'Knuddels';
  writeFileSync(manifestPath, JSON.stringify(manifest));
  build({ directory }); build({ directory, check: true });
  assert.equal(readFileSync(join(directory, 'dist/Knuddels', name), 'utf8'), source);
  const withAdditionalScript = snapshot(directory);
  writeFileSync(join(directory, 'src', name), 'const = kaputt; /*__BROWSER_SCRIPTS_MODULES__*/');
  assert.throws(() => build({ directory }), /Syntax/);
  assert.deepEqual(snapshot(directory), withAdditionalScript);
});

test('kurze Windows-Ordnersperren bei Sicherung und Übernahme werden begrenzt behandelt', { skip: process.platform !== 'win32' }, t => {
  const directory = fixture(t); build({ directory });
  writeFileSync(join(directory, 'src/Extended_EMS.js'), script('const text = "Neue Ausgabe"; /*__BROWSER_SCRIPTS_MODULES__*/'));
  const result = faultBuild(directory, `
    const fs = require('fs'), path = require('path'), rename = fs.renameSync, counts = {};
    fs.renameSync = function(a, b) {
      const phase = path.basename(String(a)); counts[phase] = (counts[phase] || 0) + 1;
      if (counts[phase] <= 2) throw Object.assign(Error('Kurzzeitige Windows-Sperre'), { code: 'EPERM' });
      return rename(a, b);
    };
    process.on('exit', () => console.log('RENAME_COUNTS:' + JSON.stringify(counts)));
  `);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /RENAME_COUNTS:\{"dist":3,"next":3\}/);
  assert.match(readFileSync(join(directory, 'dist/Knuddels/Extended_EMS.js'), 'utf8'), /Neue Ausgabe/);
  assert.equal(readdirSync(buildDirectory(directory)).length, 0);
});

test('dauerhafte Windows-Sperre bricht ab und erhält den vorherigen Stand trotz kurzer Rücksicherungssperre', { skip: process.platform !== 'win32' }, t => {
  const directory = fixture(t); build({ directory }); const before = snapshot(directory);
  const result = faultBuild(directory, `
    const fs = require('fs'), path = require('path'), rename = fs.renameSync;
    let next = 0, rollback = 0;
    fs.renameSync = function(a, b) {
      const phase = path.basename(String(a));
      if (phase === 'next') { next++; throw Object.assign(Error('Dauerhafte Windows-Sperre'), { code: 'EBUSY' }); }
      if (phase === 'previous' && ++rollback <= 2) throw Object.assign(Error('Kurze Rücksicherungssperre'), { code: 'EACCES' });
      return rename(a, b);
    };
    process.on('exit', () => console.log('RENAME_COUNTS:' + next + ':' + rollback));
  `);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Dauerhafte Windows-Sperre/);
  assert.match(result.stdout, /RENAME_COUNTS:5:3/);
  assert.deepEqual(snapshot(directory), before);
  assert.equal(readdirSync(buildDirectory(directory)).length, 0);
});

test('unsichere oder unter Windows kollidierende neue Scriptpfade werden abgewiesen', t => {
  const directory = fixture(t); build({ directory }); const before = snapshot(directory);
  const manifestPath = join(directory, 'package.json');
  const original = JSON.parse(readFileSync(manifestPath, 'utf8'));
  for (const name of ['../outside.js', 'nested/script.js', 'extended_ems.js']) {
    const manifest = structuredClone(original);
    manifest.userscriptCategories[name] = 'Knuddels';
    writeFileSync(manifestPath, JSON.stringify(manifest));
    assert.throws(() => build({ directory }), /Ungültiger Scriptdateiname|kollidierende Dateinamen/);
    assert.deepEqual(snapshot(directory), before);
  }
});

test('Kategorien steuern alle Ausgaben; zusätzliche Websites brauchen keine zweite Dateiliste', t => {
  const directory = fixture(t), path = join(directory, 'package.json');
  const manifest = JSON.parse(readFileSync(path, 'utf8'));
  manifest.userscriptCategories['Synthetic_Web.js'] = 'BeispielWeb';
  const source = '// ==UserScript==\n// @name Synthetisches Website-Script\n// @namespace fixture\n// @version ' + version + '\n// ==/UserScript==\nconst text = "Grüße";\n';
  writeFileSync(join(directory, 'src/Synthetic_Web.js'), source); writeFileSync(path, JSON.stringify(manifest));
  build({ directory }); build({ directory, check: true });
  assert.deepEqual(distributionTree(join(directory, 'dist')), {
    directories: ['BeispielWeb', 'Knuddels'], files: readDistributionEntries(directory).map(entry => entry.path).sort()
  });
  assert.equal(readFileSync(join(directory, 'dist/BeispielWeb/Synthetic_Web.js'), 'utf8'), source);
  const before = snapshot(directory);
  for (const category of ['../outside', '/absolute', 'nested/scripts', 'Knuddels.', 'CON', 'knuddels', '']) {
    manifest.userscriptCategories['Synthetic_Web.js'] = category; writeFileSync(path, JSON.stringify(manifest));
    assert.throws(() => build({ directory }), /Ungültiger|kollidierende Kategorien/);
    assert.deepEqual(snapshot(directory), before);
  }
});

test('Release-Liste übernimmt registrierte Kategoriepfade und erzeugt keine Auslieferung', t => {
  const directory = fixture(t), path = join(directory, 'package.json');
  const manifest = JSON.parse(readFileSync(path, 'utf8'));
  manifest.userscriptCategories['Synthetic_Web.js'] = 'BeispielWeb';
  writeFileSync(path, JSON.stringify(manifest));
  const result = faultBuild(directory, '', ['--list']);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.stdout.trim().split(/\r?\n/), readDistributionEntries(directory).map(entry => 'dist/' + entry.path));
  assert(!existsSync(join(directory, 'dist'))); assert(!existsSync(buildDirectory(directory)));
});

test('flache eigene Ausgaben ziehen erst nach sicherer Übernahme um; Rücksicherung erhält die alte Ordnung', t => {
  const directory = fixture(t); build({ directory });
  for (const file of distributionFiles) renameSync(join(directory, 'dist/Knuddels', file), join(directory, 'dist', file));
  removeBuild(join(directory, 'dist/Knuddels'));
  const before = snapshot(directory);
  assert.throws(() => build({ directory, check: true }), /Ausgabeordnung/);
  const result = faultBuild(directory, "const fs=require('fs'),path=require('path'),rename=fs.renameSync;fs.renameSync=function(a,b){if(path.basename(String(a))==='next')throw Error('Migration fehlgeschlagen');return rename(a,b)};");
  assert.notEqual(result.status, 0); assert.deepEqual(snapshot(directory), before);
  build({ directory }); build({ directory, check: true });
  assert.deepEqual(distributionTree(join(directory, 'dist')).directories, ['Knuddels']);
  assert.deepEqual(Object.fromEntries(Object.entries(snapshot(directory).files).map(([path, content]) => [path.split('/').at(-1), content])), before.files);
});

test('Fehler beim Schreiben neuer Unterordner berührt den gültigen Stand nicht', t => {
  const directory = fixture(t); build({ directory }); const before = snapshot(directory);
  const result = faultBuild(directory, "const fs=require('fs'),path=require('path'),write=fs.writeFileSync;fs.writeFileSync=function(a,...args){if(String(a).includes('browser-dist-')&&path.basename(String(a))==='Extended_EMS.js')throw Error('Schreibfehler im Kandidaten');return write(a,...args)};");
  assert.notEqual(result.status, 0); assert.deepEqual(snapshot(directory), before);
  assert.equal(readdirSync(buildDirectory(directory)).filter(name => name.startsWith('browser-dist-')).length, 0);
});

test('fremde verschachtelte Dateien, leere Kategorien und Verknüpfungen bleiben unangetastet', t => {
  for (const kind of ['file', 'empty', 'link']) {
    const directory = fixture(t); build({ directory });
    if (kind === 'file') writeFileSync(join(directory, 'dist/Knuddels/fremd.json'), '{"erhalten":true}');
    else if (kind === 'empty') mkdirSync(join(directory, 'dist/FremdeKategorie'));
    if (kind === 'link') {
      const before = snapshot(directory);
      // Ein synthetischer Dateisystemeintrag vermeidet echte Verknüpfungen und fremde Ziele.
      const result = faultBuild(directory, "const fs=require('fs'),path=require('path'),read=fs.readdirSync;fs.readdirSync=function(a,options){const entries=read(a,options);if(path.basename(String(a))==='dist'&&options?.withFileTypes)entries.push({name:'Verknuepfung',isSymbolicLink:()=>true});return entries;};");
      assert.notEqual(result.status, 0); assert.match(result.stderr, /Verknüpfung/);
      assert.deepEqual(snapshot(directory), before);
    } else {
      const before = snapshot(directory);
      assert.throws(() => build({ directory }), /Unerwartete/); assert.deepEqual(snapshot(directory), before);
      assert.throws(() => build({ directory, check: true }), /Unerwartete/);
    }
  }
});

test('abweichende, fehlende oder doppelte @version einer Scriptquelle ersetzt keinen gültigen Stand', t => {
  const directory = fixture(t); build({ directory }); const before = snapshot(directory);
  const path = join(directory, 'src/Extended_EMS.js'), original = readFileSync(path, 'utf8');
  for (const invalid of [original.replace('// @version ' + version, '// @version 9.9'), original.replace('// @version ' + version + '\n', ''),
    original.replace('// ==/UserScript==', '// @version ' + version + '\n// ==/UserScript==')]) {
    writeFileSync(path, invalid);
    assert.throws(() => build({ directory }), /@version/); assert.deepEqual(snapshot(directory), before);
    assert.throws(() => build({ directory, check: true }), /@version/);
  }
  const manifestPath = join(directory, 'package.json'), manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  writeFileSync(path, original);
  for (const value of ['1.1.0', '1', 'v1.1']) {
    writeFileSync(manifestPath, JSON.stringify({ ...manifest, version: value }));
    assert.throws(() => build({ directory }), /Produktversion/); assert.deepEqual(snapshot(directory), before);
  }
});
