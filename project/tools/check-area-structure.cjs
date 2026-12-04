'use strict';
// Gemeinsame Strukturprüfung einer Bereichswurzel project/<bereich>/ (npm run check:structure).
// Der Bereich übergibt nur seine Daten: erlaubte Wurzeleinträge, Pflichtpfade, werkzeugeigene ignorierte Orte
// und bei UserApps die gemeinsamen Bezüge. Fachliche Zusatzprüfungen (Modulgrenzen, Auslieferung) bleiben im
// Bereich. Stammdateien, Workflows, Pins und Pfadfilter prüft allein die Stammprüfung.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { areaPaths } = require('./testing/paths.cjs');

const ENTRY_FILE = /^(?:readme(?:\..*)?|agents(?:\.override)?\.md|agents?-rules\.json|\.github)$/i;
const API_REFERENCES = ['knuddels-userapp-backend-api.js', 'knuddels-webapp-frontend-api.js'];

const posix = file => file.split(path.sep).join('/');
const inside = (file, directory) => file === directory || file.startsWith(directory + path.sep);

function git(cwd, args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8' }).split('\0').filter(Boolean);
}

// Eigene Dateien des Bereichs: versioniert oder unversioniert und nicht ignoriert (vor dem ersten Commit gleich).
function areaInventory(areaRoot) {
  return git(areaRoot, ['ls-files', '-z', '--cached', '--others', '--exclude-standard'])
    .filter(file => fs.existsSync(path.join(areaRoot, file)) && fs.statSync(path.join(areaRoot, file)).isFile());
}

// Relative Linkziele aller Markdown-Dateien existieren und liegen im Repository; Ziele im Bereich sind eigene Dateien.
function linkFindings(paths, inventory) {
  const own = new Set(inventory), out = [];
  for (const name of inventory.filter(file => file.endsWith('.md'))) {
    const text = fs.readFileSync(path.join(paths.areaRoot, name), 'utf8');
    for (const match of text.matchAll(/!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)|(?:src|href)="([^"]+)"/g)) {
      const target = decodeURIComponent((match[1] || match[2]).split('#')[0]);
      if (!target || /^(?:\w+:|\/\/)/.test(target)) continue;
      const resolved = path.resolve(paths.areaRoot, path.dirname(name), target);
      if (!inside(resolved, paths.repositoryRoot)) out.push(`Linkziel außerhalb des Repositorys in ${name}: ${target}`);
      else if (!fs.existsSync(resolved)) out.push(`Fehlendes Linkziel in ${name}: ${target}`);
      else if (inside(resolved, paths.areaRoot) && fs.statSync(resolved).isFile() && !own.has(posix(path.relative(paths.areaRoot, resolved)))) {
        out.push(`Linkziel ist nicht versioniert in ${name}: ${target}`);
      }
    }
  }
  return out;
}

// Gemeinsame Bezüge der UserApps: Signaturreferenzen, Emulator-Laufzeit und bei Bedarf die API-Submodule.
function userappFindings(paths, { submodules }) {
  const out = [];
  for (const name of API_REFERENCES) {
    if (!fs.existsSync(path.join(paths.apiReferenceRoot, name))) out.push(`Gemeinsame Knuddels-Signaturreferenz fehlt: project/extern/referenz/${name}`);
  }
  if (!fs.existsSync(path.join(paths.emulatorRoot, 'server.js'))) out.push('Gemeinsame Emulator-Laufzeit fehlt: project/emulator/Emulator/server.js');
  if (submodules) {
    for (const name of ['UserApps/README.md', 'UserApps.wiki/Home.md']) {
      if (!fs.existsSync(path.join(paths.externRoot, name))) {
        out.push(`Referenz-Submodul ist nicht initialisiert: project/extern/${name} (git submodule update --init -- project/extern)`);
      }
    }
  }
  return out;
}

// Liefert alle Befunde der Bereichswurzel. allowedRoot: zulässige Einträge direkt im Bereich; required: Pflichtpfade;
// allowedIgnored: werkzeugeigene ignorierte Orte; userapp: { submodules } für die UserApp-Bezüge; requireTracked:
// ab dem ersten Commit keine unversionierten Dateien im Bereich.
function checkAreaStructure(area, { allowedRoot, required = [], allowedIgnored = ['node_modules/'], userapp = null, requireTracked = false, root } = {}) {
  const paths = areaPaths(area, root ? { root } : {});
  const { areaRoot, repositoryRoot } = paths;
  const out = [];
  const inventory = areaInventory(areaRoot);
  const allowed = new Set(allowedRoot);
  for (const name of fs.readdirSync(areaRoot)) if (!allowed.has(name)) out.push(`Unzulässiger Eintrag in der Bereichswurzel project/${area}: ${name}`);
  for (const file of inventory) {
    if (!allowed.has(file.split('/')[0])) out.push(`Unerwarteter Bereichspfad: ${file}`);
    if (file.split('/').some(part => ENTRY_FILE.test(part))) out.push(`README-, AGENTS-, Regeldateien und .github gehören nur in den Repository-Stamm: ${file}`);
  }
  for (const file of required) if (!fs.existsSync(path.join(areaRoot, file))) out.push(`Pflichtpfad des Bereichs fehlt: ${file}`);
  for (const file of git(areaRoot, ['ls-files', '-z', '--others', '--ignored', '--exclude-standard', '--directory'])) {
    if (!allowedIgnored.some(prefix => file === prefix || file.startsWith(prefix))) out.push(`Ausgabe außerhalb von build/${area}/: ${file}`);
  }
  if (spawnSync('git', ['check-ignore', '-q', `build/${area}/dist/probe`], { cwd: repositoryRoot }).status !== 0) {
    out.push(`Der Ausgabeort build/${area}/ muss ignoriert sein.`);
  }
  if (requireTracked && spawnSync('git', ['rev-parse', '--verify', '--quiet', 'HEAD'], { cwd: repositoryRoot }).status === 0) {
    for (const file of git(areaRoot, ['ls-files', '-z', '--others', '--exclude-standard'])) out.push(`Pflichtinhalt ist nicht versioniert: ${file}`);
  }
  out.push(...linkFindings(paths, inventory));
  if (userapp) out.push(...userappFindings(paths, userapp));
  return out;
}

// Gibt die Befunde (gemeinsame und bereichseigene) aus und setzt den Exitcode.
function reportAreaStructure(area, findings) {
  if (findings.length) {
    console.error(`Strukturprüfung project/${area} fehlgeschlagen:\n- ` + findings.join('\n- '));
    process.exitCode = 1;
  } else {
    console.log(`Strukturprüfung project/${area} erfolgreich.`);
  }
}

module.exports = { checkAreaStructure, reportAreaStructure, areaInventory };
