// Prüft die verbindliche Quellen- und Auslieferungsstruktur des Bereichs project/only-men.
// Stammprüfungen (README, AGENTS.md, Regeldatei, .gitmodules) übernimmt die zentrale Stammprüfung.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('node:child_process');
const { areaPaths } = require('../../tools/testing/paths.cjs');
const AREA_NAME = 'only-men';
const { emulatorRoot: EMULATOR, apiReferenceRoot: API_REFERENCE, userAppsRoot: API, userAppsWikiRoot: API_WIKI } = require('../../tools/userapp-paths.cjs');
const { areaRoot: AREA, repositoryRoot: REPOSITORY, buildRoot: BUILD } = areaPaths(AREA_NAME);
const fail = message => { throw new Error(message); };
const posix = name => name.split(path.sep).join('/');
const inside = (file, directory) => file === directory || file.startsWith(directory + path.sep);

// Bereichseigene Pflichtdateien (relativ zur Bereichswurzel).
const required = [
  'UEBERBLICK.md',
  'docs/screenshots/onlymen-entdecken-beispieldaten.png',
  'docs/VORSCHAU.md',
  'tools/capturePreview.js',
  'src/backend/main.js',
  'src/client/only-men.html',
  'tools/buildDist.js',
  'package.json',
  'package-lock.json'
];
// Veraltete oder falsch platzierte Auslieferungs- und Ausgabepfade in der Bereichswurzel (auch die frühere innere project/-Ebene).
const forbidden = ['project', 'app', 'upload', 'release', 'www', 'server', 'API', 'work', 'build', 'dist'];
// Erlaubte Einträge der flachen Bereichswurzel nach dem gemeinsamen Standard.
const allowedAreaEntries = ['UEBERBLICK.md', 'CHANGELOG.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md', 'testplan.json', '.gitignore',
  '.local', 'assets', 'docs', 'src', 'tests', 'tools', 'package.json', 'package-lock.json', 'node_modules'];
// Technisch unvermeidbare, ignorierte Werkzeugorte innerhalb des Bereichs; alles andere gehört nach build/only-men/.
const allowedIgnored = ['node_modules/', '.local/'];

required.forEach(entry => { if (!fs.existsSync(path.join(AREA, entry))) fail('Fehlt: ' + entry); });
forbidden.forEach(entry => { if (fs.existsSync(path.join(AREA, entry))) fail('Veralteter Auslieferungs- oder Ausgabepfad vorhanden: ' + entry); });
fs.readdirSync(AREA).forEach(entry => {
  if (!allowedAreaEntries.includes(entry)) fail('Unzulässiger Bestand in der Bereichswurzel: ' + entry);
});

// Gemeinsame Bezüge des Monorepos: Emulator-Laufzeit und API-Referenzen liegen außerhalb des Bereichs.
if (!fs.existsSync(path.join(EMULATOR, 'server.js'))) fail('Gemeinsame Emulator-Laufzeit fehlt: ' + posix(path.relative(REPOSITORY, EMULATOR)));
for (const name of ['knuddels-userapp-backend-api.js', 'knuddels-webapp-frontend-api.js']) {
  if (!fs.existsSync(path.join(API_REFERENCE, name))) fail('Gemeinsame Knuddels-Signaturreferenz fehlt: project/extern/referenz/' + name);
}
for (const reference of [API, API_WIKI]) {
  if (!fs.existsSync(path.join(reference, 'README.md')) && !fs.existsSync(path.join(reference, 'Home.md'))) {
    fail('API-Referenz nicht initialisiert: git submodule update --init -- project/extern');
  }
}

// Eigene Dateien: versioniert oder noch unversioniert und nicht ignoriert; bereichsrelative Pfade nur bei Aufruf in der Bereichswurzel.
const git = args => execFileSync('git', ['-C', AREA, ...args, '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);
const ownFiles = git(['ls-files', '--cached', '--others', '--exclude-standard'])
  .filter(name => fs.existsSync(path.join(AREA, name)) && fs.statSync(path.join(AREA, name)).isFile());
const ownSet = new Set(ownFiles);
for (const name of ownFiles) {
  const base = path.basename(name);
  if (/^readme(?:\..*)?$/i.test(base) || /^agents(?:\.override)?\.md$/i.test(base) || /^agents?-rules\.json$/i.test(base) ||
      /(^|\/)\.github(\/|$)/.test(name)) {
    fail('Nicht erlaubt im Bereich (gehört nur in den Repository-Stamm): ' + name);
  }
}
const ignored = git(['ls-files', '--others', '--ignored', '--exclude-standard', '--directory']);
for (const name of ignored) {
  if (!allowedIgnored.some(prefix => name === prefix || name.startsWith(prefix))) {
    fail('Ausgabe außerhalb von build/' + AREA_NAME + '/: ' + name);
  }
}
if (fs.existsSync(BUILD) && !inside(BUILD, path.join(REPOSITORY, 'build'))) fail('Ungültiger Ausgabeort.');

// Relative Linkziele aller Markdown-Dateien des Bereichs existieren; Ziele innerhalb des Bereichs sind versioniert.
for (const name of ownFiles.filter(name => name.endsWith('.md'))) {
  const content = fs.readFileSync(path.join(AREA, name), 'utf8');
  for (const match of content.matchAll(/!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)|(?:src|href)="([^"]+)"/g)) {
    const target = decodeURIComponent((match[1] || match[2]).split('#')[0]);
    if (!target || /^(?:\w+:|\/\/)/.test(target)) continue;
    const resolved = path.resolve(AREA, path.dirname(name), target);
    if (!inside(resolved, REPOSITORY)) fail('Linkziel außerhalb des Repositorys in ' + name + ': ' + target);
    if (!fs.existsSync(resolved)) fail('Fehlendes Linkziel in ' + name + ': ' + target);
    if (inside(resolved, AREA) && fs.statSync(resolved).isFile() && !ownSet.has(posix(path.relative(AREA, resolved)))) {
      fail('Unversioniertes Linkziel in ' + name + ': ' + target);
    }
  }
}

console.log('Bereichsstruktur project/' + AREA_NAME + ' ist gültig.');
