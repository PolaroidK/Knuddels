// Prüft die verbindliche Quellen- und Auslieferungsstruktur des Bereichs project/only-men.
// Stammprüfungen (README, AGENTS.md, Regeldatei, .gitmodules) übernimmt die zentrale Stammprüfung.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('node:child_process');
const { AREA, REPOSITORY, BUILD, EMULATOR, API, API_WIKI, API_REFERENCE } = require('./areaPaths');
const AREA_NAME = 'only-men';
const fail = message => { throw new Error(message); };
const posix = name => name.split(path.sep).join('/');
const inside = (file, directory) => file === directory || file.startsWith(directory + path.sep);

// Bereichseigene Pflichtdateien (relativ zur Bereichswurzel).
const required = [
  'UEBERBLICK.md',
  'project/docs/screenshots/onlymen-entdecken-beispieldaten.png',
  'project/docs/VORSCHAU.md',
  'project/tools/capturePreview.js',
  'project/assets',
  'project/src/backend/main.js',
  'project/src/client/only-men.html',
  'project/tools/buildDist.js',
  'project/package.json',
  'project/package-lock.json'
];
// Veraltete oder falsch platzierte Auslieferungs- und Ausgabepfade in der Bereichswurzel.
const forbidden = ['app', 'upload', 'release', 'www', 'server', 'src', 'assets', 'tools', 'API', 'work', 'docs', 'build', 'dist',
  'package.json', 'package-lock.json', 'node_modules'];
// Erlaubte Einträge der Bereichswurzel nach dem gemeinsamen Standard.
const allowedAreaEntries = ['UEBERBLICK.md', 'project', 'CHANGELOG.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md', 'SECURITY.md',
  '.gitignore', '.gitattributes', '.editorconfig', 'global.json', 'NuGet.Config'];
const allowedProjectEntries = ['.local', 'assets', 'docs', 'src', 'tools', 'package.json', 'package-lock.json', 'node_modules'];
// Technisch unvermeidbare, ignorierte Werkzeugorte innerhalb des Bereichs; alles andere gehört nach build/only-men/.
const allowedIgnored = ['project/node_modules/', 'project/.local/'];

required.forEach(entry => { if (!fs.existsSync(path.join(AREA, entry))) fail('Fehlt: ' + entry); });
forbidden.forEach(entry => { if (fs.existsSync(path.join(AREA, entry))) fail('Veralteter Auslieferungs- oder Ausgabepfad vorhanden: ' + entry); });
fs.readdirSync(AREA).forEach(entry => {
  if (!allowedAreaEntries.includes(entry) && !/\.cmd$/i.test(entry)) fail('Unzulässiger Bestand in der Bereichswurzel: ' + entry);
});
fs.readdirSync(path.join(AREA, 'project')).forEach(entry => {
  if (!allowedProjectEntries.includes(entry)) fail('Unzulässiger Bestand unter project/: ' + entry);
});

// Gemeinsame Bezüge des Monorepos: Emulator-Laufzeit und API-Referenzen liegen außerhalb des Bereichs.
if (!fs.existsSync(path.join(EMULATOR, 'server.js'))) fail('Gemeinsame Emulator-Laufzeit fehlt: ' + posix(path.relative(REPOSITORY, EMULATOR)));
for (const name of ['knuddels-userapp-backend-api.js', 'knuddels-webapp-frontend-api.js']) {
  if (!fs.existsSync(path.join(API_REFERENCE, name))) fail('Gemeinsame Knuddels-Signaturreferenz fehlt: project/api/referenz/' + name);
}
for (const reference of [API, API_WIKI]) {
  if (!fs.existsSync(path.join(reference, 'README.md')) && !fs.existsSync(path.join(reference, 'Home.md'))) {
    fail('API-Referenz nicht initialisiert: git submodule update --init -- project/api');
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

// Der Bereich besitzt genau seine präfixierten Workflows im Stamm; externe Actions sind vollständig gepinnt.
const workflows = path.join(REPOSITORY, '.github', 'workflows');
const ownWorkflows = fs.existsSync(workflows) ? fs.readdirSync(workflows).filter(name => new RegExp('^' + AREA_NAME + '-.*\\.ya?ml$').test(name)) : [];
if (!ownWorkflows.includes(AREA_NAME + '-ci.yml')) fail('Workflow .github/workflows/' + AREA_NAME + '-ci.yml fehlt.');
for (const name of ownWorkflows) {
  const content = fs.readFileSync(path.join(workflows, name), 'utf8');
  for (const match of content.matchAll(/uses:\s*[^\s@]+@([^\s]+)/g)) {
    if (!/^[a-f0-9]{40}$/.test(match[1])) fail('Nicht vollständig gepinnte Action in .github/workflows/' + name);
  }
  if (!/^\s+-\s+'project\/only-men\/\*\*'\s*$/m.test(content)) fail('Pfadfilter project/only-men/** fehlt in .github/workflows/' + name);
}
console.log('Bereichsstruktur project/' + AREA_NAME + ' ist gültig.');
