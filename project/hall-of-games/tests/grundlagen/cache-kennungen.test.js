// Stufe 1: zentral berechnete Cache-Kennungen hängen nur von eigenen Quellen und tatsächlich geladenen Abhängigkeiten ab.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { cacheRevisions } = require('../../tools/cache-revisions');
const packages = require('../../contracts/game-packages');

const root = path.resolve(__dirname, '../../src');
function sources(folder, scope) {
  return fs.readdirSync(folder, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(folder, entry.name), key = scope + '/' + entry.name;
    return entry.isDirectory() ? sources(file, key) : [{ file, key }];
  });
}
const client = sources(path.join(root, 'client'), 'client'), backend = sources(path.join(root, 'backend'), 'backend');
const ids = Object.keys(packages).filter(id => id !== 'shared').sort();
// Inhaltsmodell ohne Dateiänderung: nur der gewählte Pfad erhält einen anderen Inhalt.
const revisions = (changed = '') => cacheRevisions(client, backend, packages, file => file + (changed && file.endsWith(path.normalize(changed)) ? '\nÄnderung' : ''));
const baseline = revisions();
const affected = file => { const after = revisions(file); return ids.filter(id => after.games[id] !== baseline.games[id]); };
const consumers = resource => ids.filter(id => fs.readFileSync(path.join(root, 'client/games', id, 'index.html'), 'utf8').includes('../../' + resource));

test('eine reine Billard-Änderung lässt Knuddelkästchens Kennung und HTML-Pfad unverändert', () => {
  assert.deepEqual(affected('client/games/billiard/index.html'), ['billiard']);
  assert.deepEqual(affected('client/games/knuddelkaestchen/index.html'), ['knuddelkaestchen']);
});

test('gemeinsame Bausteine erneuern genau ihre Verbraucher, Menü-News nur die gemeinsame Kennung', () => {
  for (const file of ['app/hog-sound.js', 'app/game-help.js', 'app/hog-state-sync.js']) assert.deepEqual(affected('client/' + file), consumers(file), file);
  assert.deepEqual(affected('client/assets/boards/navy-gold-chessboard-v1.png'), ['dame', 'schach']);
  assert.deepEqual(affected('client/app/menu-news.js'), []);
  assert.notEqual(revisions('client/app/menu-news.js').default, baseline.default);
});
