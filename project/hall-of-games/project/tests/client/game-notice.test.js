const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../../src/client');

test('bevorzugt Sitzungswarnungen und lässt normale Hinweise sowie Ergebnisse im Spiel', () => {
  const context = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'app/game-notice.js'), 'utf8'), context);
  const critical = context.window.HogGameNotice.critical;
  const warning = 'Die Hall of Games startet gleich neu; laufende Partien werden nicht erhalten bleiben.';
  assert.equal(critical({ phase: 'active', notice: warning }), warning);
  assert.equal(critical({ phase: 'choose', notice: warning }), warning);
  assert.equal(critical({ phase: 'finished', notice: warning }), '');
  assert.equal(critical({ phase: 'active', notice: 'Anna ist am Zug.' }), '');
  assert.equal(critical(null), '');
});

test('lädt den gemeinsamen Warnungsvertrag vor allen betroffenen Spielcontrollern', () => {
  const packages = require('../../config/game-packages');
  for (const game of ['dame', 'four-knuddel', 'knuddelkaestchen', 'knuddelmory', 'knuddelmuehle', 'knuddelmerkmale', 'knuddelpfade', 'knuddelminen', 'mau-mau', 'reversi']) {
    const html = fs.readFileSync(path.join(root, 'games', game, 'index.html'), 'utf8');
    assert.ok(html.includes('../../app/game-notice.js'), game);
    assert.ok(html.indexOf('../../app/game-notice.js') < html.indexOf('src="app/'), game);
    assert.ok(packages[game].clientDependencies.includes('app/game-notice.js'), game);
  }
});
