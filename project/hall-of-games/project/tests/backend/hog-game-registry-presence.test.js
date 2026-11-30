const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('räumt die Nicklisten-Präsenz beim Verlassen des Channels auf', () => {
  const context = { HOG: { core: {} } };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'backend', 'core', 'HogGameRegistry.js'), 'utf8'), context);
  const cleared = [], left = [], user = { getUserId: () => 7 };
  const registry = context.HOG.core.createGameRegistry({ clear: (entry) => cleared.push(entry) });
  registry.register({ id: 'test', onUserLeft: (entry) => left.push(entry) });
  registry.onUserLeft(user);
  assert.deepEqual(left, [user]);
  assert.deepEqual(cleared, [user]);
});

test('übergibt die Spielsitzung für die Popup-Schließung an die Präsenz', () => {
  const context = { HOG: { core: {} } };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'backend', 'core', 'HogGameRegistry.js'), 'utf8'), context);
  const sessions = [], session = { getAppContent: () => ({}) };
  const registry = context.HOG.core.createGameRegistry({ playing: (user, gameId, entry) => sessions.push(entry) });
  registry.register({ id: 'test', eventPrefixes: ['hog:test:'], onEventReceived() {} });
  registry.onEventReceived({}, 'hog:test:move', {}, session);
  assert.deepEqual(sessions, [session]);
});

test('liest Spielnachweise und Detailstatistiken zentral statt über einzelne Lobbys', () => {
  const values = { billiard: { games: 1, wins: 1, draws: 0, humanGames: 1 }, schach: { games: 2, wins: 0, draws: 1, humanGames: 2 } };
  const context = { HOG: { core: { createGameStats: () => ({ forUser: (user, gameId) => user.id === 7 ? values[gameId] || { games: 0, wins: 0, draws: 0, humanGames: 0 } : null }) } } };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'backend', 'core', 'HogGameRegistry.js'), 'utf8'), context);
  const registry = context.HOG.core.createGameRegistry(), player = { id: 7 };
  registry.register({ id: 'billiard' }); registry.register({ id: 'schach' }); registry.register({ id: 'knuno' });
  assert.deepEqual(registry.playedGameIds(player), ['billiard', 'schach']);
  assert.deepEqual(registry.playerStats(player), { billiard: values.billiard, schach: values.schach });
});
