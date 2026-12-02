// Prüft Bereichsstruktur und verbindliche Modulgrenzen der Hall of Games.
// Geprüft wird ausschließlich die Bereichswurzel project/hall-of-games; der Repository-Stamm
// (README.md, AGENTS.md, agent-rules.json, .gitmodules) wird zentral geprüft.
const fs = require('fs');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const { areaPaths } = require('../../../tools/testing/paths.cjs');
const AREA_NAME = 'hall-of-games';
const { areaRoot: AREA_ROOT, repositoryRoot: REPOSITORY_ROOT, buildRoot: BUILD_ROOT } = areaPaths(AREA_NAME);

const ROOT = AREA_ROOT;
const BACKEND = path.join(ROOT, 'project', 'src', 'backend');
const CLIENT = path.join(ROOT, 'project', 'src', 'client');
const errors = [];

function files(root) {
  return fs.readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(root, entry.name);
    return entry.isDirectory() ? files(full) : [full];
  });
}
function check(condition, message) { if (!condition) { errors.push(message); } }
function source(file) { return fs.readFileSync(file, 'utf8'); }
function relative(file) { return path.relative(ROOT, file).split(path.sep).join('/'); }
// git liefert bereichsrelative Pfade nur bei Aufruf in der Bereichswurzel.
function git(args) { return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).split('\0').filter(Boolean); }

// --- Bereichswurzel ---------------------------------------------------------------
['UEBERBLICK.md', 'project/package.json', 'project/package-lock.json', 'project/src/backend/main.js', 'project/src/backend/app.config'].forEach((file) => {
  check(fs.existsSync(path.join(ROOT, file)), 'Erforderlicher Bereichspfad fehlt: ' + file);
});
const forbiddenRoot = ['package.json', 'package-lock.json', 'node_modules', 'src', 'server', 'www', 'Emulator', 'API', 'build', 'dist', 'dist.new', 'dist.old', '.github', '.gitmodules', 'agent-rules.json', 'agents-rules.json'];
forbiddenRoot.forEach((name) => check(!fs.existsSync(path.join(ROOT, name)), 'Unzulässiger Eintrag in der Bereichswurzel: ' + name));
// Die Knuddels-Signaturreferenzen liegen gemeinsam unter project/api/referenz im Repository-Stamm.
check(!fs.existsSync(path.join(ROOT, 'project', 'API')), 'Keine bereichseigenen API-Kopien; gemeinsame Quelle ist project/api/referenz.');
['knuddels-userapp-backend-api.js', 'knuddels-webapp-frontend-api.js'].forEach((name) => {
  check(fs.existsSync(path.join(REPOSITORY_ROOT, 'project', 'api', 'referenz', name)), 'Gemeinsame API-Referenz fehlt: project/api/referenz/' + name);
});
// Versionierte und versionierbare (nicht ignorierte) Dateien des Bereichs; vor dem ersten Commit zählen
// unversionierte, nicht ignorierte Dateien mit, damit die Prüfung auch im Starter-Stand gilt.
const tracked = git(['ls-files', '-z', '--cached', '--others', '--exclude-standard']);
const allowedRoot = new Set(['.git', '.local', '.gitignore', '.gitattributes', '.editorconfig', 'UEBERBLICK.md', 'CHANGELOG.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md', 'SECURITY.md', 'project']);
fs.readdirSync(ROOT).forEach(name => check(allowedRoot.has(name) || /\.cmd$/i.test(name), 'Unerwarteter Eintrag in der Bereichswurzel: ' + name));
tracked.forEach(file => check(allowedRoot.has(file.split('/')[0]) || /^[^/]+\.cmd$/i.test(file), 'Unerwarteter versionierter Bereichspfad: ' + file));
tracked.forEach(file => check(!/(?:^|\/)(?:README(?:\.[^/]+)?|AGENTS(?:\.override)?\.md|agents?-rules\.json)$/i.test(file), 'Keine README-, AGENTS- oder Regeldatei im Bereich: ' + file));
check(!tracked.some(file => file.startsWith('.github/')), 'Keine .github-Dateien im Bereich; Workflows liegen im Repository-Stamm.');

// UEBERBLICK.md: alle relativen Linkziele existieren und sind versioniert.
for (const match of source(path.join(ROOT, 'UEBERBLICK.md')).matchAll(/(?:\]\(|src=")([^"\s)#]+)(?:#[^\s)]*)?[)"]/g)) {
  const target = match[1];
  if (/^(?:https?:|data:|mailto:)/.test(target)) continue;
  if (target === '../../README.md') {
    check(fs.existsSync(path.join(ROOT, target)) && git(['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', target]).length > 0, 'Stamm-README fehlt oder ist ignoriert.');
    continue;
  }
  check(!target.startsWith('../'), 'UEBERBLICK-Ziel liegt außerhalb des Bereichs: ' + target);
  check(fs.existsSync(path.join(ROOT, target)), 'UEBERBLICK-Ziel fehlt: ' + target);
  check(tracked.includes(target), 'UEBERBLICK-Ziel ist nicht versioniert: ' + target);
}

// Gebaute UserApp-Dateien gehören nicht zum versionierten Quellenbestand.
// Einzige Ausgabe ist build/hall-of-games/dist; ein dist/ in der Bereichswurzel ist oben verboten.
check(spawnSync('git', ['check-ignore', '-q', path.join(BUILD_ROOT, 'dist', 'main.js')], { cwd: REPOSITORY_ROOT }).status === 0, 'Der FTP-Kandidat unter build/' + AREA_NAME + '/dist muss ignoriert sein.');
['project/src', 'project/tests', 'project/tools', 'project/config'].forEach((folder) => {
  check(tracked.some(file => file.startsWith(folder + '/')), 'Versionierter Bereichsordner fehlt: ' + folder);
});

// Keine Ausgaben außerhalb build/hall-of-games/: ignorierte Dateien im Bereich nur an werkzeugeigenen Orten.
const ignored = git(['ls-files', '-z', '--others', '--ignored', '--exclude-standard', '--directory']);
const toolOwned = /^(?:\.local\/|project\/node_modules\/)/;
ignored.forEach(file => check(toolOwned.test(file), 'Ausgabe außerhalb von build/' + AREA_NAME + '/: ' + file));
check(path.relative(REPOSITORY_ROOT, BUILD_ROOT).split(path.sep).join('/') === 'build/' + AREA_NAME, 'Ausgabeort muss build/' + AREA_NAME + ' im Repository-Stamm sein.');

// Bereichseigene Workflows im Repository-Stamm: vollständig gepinnte Actions.
const workflows = path.join(REPOSITORY_ROOT, '.github', 'workflows');
const ownWorkflows = fs.existsSync(workflows) ? fs.readdirSync(workflows).filter(name => name.startsWith(AREA_NAME + '-') && /\.ya?ml$/.test(name)) : [];
check(ownWorkflows.includes(AREA_NAME + '-ci.yml'), 'Workflow .github/workflows/' + AREA_NAME + '-ci.yml fehlt.');
for (const name of ownWorkflows) {
  const text = source(path.join(workflows, name));
  for (const match of text.matchAll(/\buses:\s*([^\s#]+)/g)) {
    check(match[1].startsWith('./') || /@[a-f0-9]{40}$/.test(match[1]), 'Action muss vollständig gepinnt sein (' + name + '): ' + match[1]);
  }
  check(/persist-credentials:\s*false/.test(text), 'Checkout ohne persistierte Zugangsdaten erforderlich: ' + name);
  check(!/retention-days:\s*(?!1\b)\d+/.test(text), 'Artefakt-Uploads nur mit retention-days: 1: ' + name);
}

// --- Modulgrenzen ---------------------------------------------------------------
files(BACKEND).filter((file) => file.endsWith('.js') && path.basename(file) !== 'HogRandom.js').forEach((file) => {
  check(!/\bMath\.random\b/.test(source(file)), relative(file) + ' darf keine eigene Zufallsquelle verwenden.');
});
files(CLIENT).filter((file) => file.endsWith('.js') && path.basename(file) !== 'channel-theme.js').forEach((file) => {
  const text = source(file);
  check(!/\bClient\.(?:sendEvent|addEventListener)\b/.test(text), relative(file) + ' muss HogClientTransport verwenden.');
  if (relative(file).indexOf('/vendor/') === -1) {
    check(!/\bMath\.random\b/.test(text), relative(file) + ' muss HogClientRandom verwenden.');
  }
});
files(path.join(CLIENT, 'games')).filter((file) => /\.(?:js|css|html)$/.test(file)).forEach((file) => {
  const text = source(file);
  check(!/\.\.\/billiard\//.test(text), relative(file) + ' darf keine Spielimplementierung aus Billard importieren.');
  check(!/\.\.\/knuffeln\/styles\//.test(text), relative(file) + ' darf keine Spielstyles aus Knuffeln importieren.');
});
check(!fs.existsSync(path.join(CLIENT, 'games', 'dame', 'assets', 'dame-board-hog.png')), 'Dame muss das zentrale Schachbrett-Asset verwenden.');
const manifest = source(path.join(ROOT, 'project', 'config', 'game-packages.js'));
check(/const poolClient = \['app\/pool\/',/.test(manifest), 'Das Paketmanifest muss die gemeinsame Pool-Clientbasis deklarieren.');
const packages = require('../config/game-packages');
const poolPackages = Object.values(packages).filter(entry => (entry.clientDependencies || []).includes('app/pool/'));
check(poolPackages.length > 0 && poolPackages.every(entry => (entry.backendDependencies || []).includes('shared/pool/')), 'Das Paketmanifest muss die gemeinsame Pool-Backendbasis deklarieren.');
const build = source(path.join(ROOT, 'project', 'tools', 'buildDist.js'));
['GAME_ONLY_ASSET_PREFIXES', 'RELEASE_BOARD_ASSETS', 'sharedGameKeys', 'BILLIARD'].forEach((name) => check(build.indexOf(name) === -1, 'buildDist.js darf keine zweite Paketwahrheit (' + name + ') enthalten.'));
if (errors.length) {
  console.error('Struktur-/Architekturprüfung fehlgeschlagen:\n- ' + errors.join('\n- '));
  process.exitCode = 1;
} else {
  console.log('Struktur-/Architekturprüfung erfolgreich.');
}
