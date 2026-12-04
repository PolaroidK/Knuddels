// check:structure der Hall of Games: gemeinsame Strukturprüfung der Bereichswurzel (project/tools/check-area-structure.cjs)
// und die verbindlichen Modulgrenzen dieses Bereichs. Stammdateien, Workflows und Pins prüft die Stammprüfung.
const fs = require('fs');
const path = require('path');
const { checkAreaStructure, reportAreaStructure } = require('../../tools/check-area-structure.cjs');

const ROOT = path.resolve(__dirname, '..');
const BACKEND = path.join(ROOT, 'src', 'backend');
const CLIENT = path.join(ROOT, 'src', 'client');
const errors = checkAreaStructure('hall-of-games', {
  allowedRoot: ['.local', '.gitignore', 'UEBERBLICK.md', 'CHANGELOG.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md', 'licenses', 'testplan.json',
    'package.json', 'package-lock.json', 'node_modules', 'assets', 'contracts', 'docs', 'src', 'tests', 'tools'],
  required: ['UEBERBLICK.md', 'package.json', 'package-lock.json', 'src/backend/main.js', 'src/backend/app.config', 'contracts', 'tests', 'tools'],
  allowedIgnored: ['.local/', 'node_modules/'],
  userapp: { submodules: false },
});

function files(root) {
  return fs.readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(root, entry.name);
    return entry.isDirectory() ? files(full) : [full];
  });
}
function check(condition, message) { if (!condition) { errors.push(message); } }
function source(file) { return fs.readFileSync(file, 'utf8'); }
function relative(file) { return path.relative(ROOT, file).split(path.sep).join('/'); }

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
const manifest = source(path.join(ROOT, 'contracts', 'game-packages.js'));
check(/const poolClient = \['app\/pool\/',/.test(manifest), 'Das Paketmanifest muss die gemeinsame Pool-Clientbasis deklarieren.');
const packages = require('../contracts/game-packages');
const poolPackages = Object.values(packages).filter(entry => (entry.clientDependencies || []).includes('app/pool/'));
check(poolPackages.length > 0 && poolPackages.every(entry => (entry.backendDependencies || []).includes('shared/pool/')), 'Das Paketmanifest muss die gemeinsame Pool-Backendbasis deklarieren.');
const build = source(path.join(ROOT, 'tools', 'build-dist.js'));
['GAME_ONLY_ASSET_PREFIXES', 'RELEASE_BOARD_ASSETS', 'sharedGameKeys', 'BILLIARD'].forEach((name) => check(build.indexOf(name) === -1, 'build-dist.js darf keine zweite Paketwahrheit (' + name + ') enthalten.'));
reportAreaStructure('hall-of-games', errors);
