// Stufe 1: Spielkatalog, Favoriten, Spielregister mit Ereignisrouting und Nicklisten-Präsenz.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadBackend, plain } = require('../hilfen/backend');

function setup(globals = {}) {
  const { HOG } = loadBackend(['core/HogGameCatalog.js', 'core/HogGameFavorites.js', 'core/HogGameRegistry.js', 'core/HogNicklistGamePresence.js'],
    { core: [], globals: { KnuddelsServer: { getFullImagePath: asset => 'https://hog.example/' + asset }, ...globals } });
  return HOG;
}

function persistence() {
  const values = {};
  return { getObject: (key, fallback) => key in values ? values[key] : fallback, setObject: (key, value) => { values[key] = JSON.parse(JSON.stringify(value)); } };
}

test('Katalog öffnet nur registrierte, sichtbare Spiele und speichert nur bekannte Favoriten', () => {
  const HOG = setup(), opened = [], store = persistence(), user = { getPersistence: () => store };
  const catalog = HOG.game.createGameCatalog({ list: () => [{ id: 'billiard' }, { id: 'knuddelturm', hidden: true }], has: id => ['billiard', 'knuddelturm'].includes(id), open: (who, id) => opened.push(id) });
  assert.deepEqual(plain(catalog.list()).map(game => game.id), ['billiard']);
  for (const id of ['unbekannt', 'knuddelturm', 'billiard']) catalog.open(user, id);
  assert.deepEqual(opened, ['billiard']);
  const favorites = HOG.game.createGameFavorites(catalog);
  assert.deepEqual(plain(favorites.toggle(user, 'billiard')), ['billiard']);
  assert.deepEqual(plain(favorites.toggle(user, 'unbekannt')), ['billiard']);
  assert.deepEqual(plain(favorites.toggle(user, 'billiard')), []);
});

test('Register routet nur registrierte Präfixe, räumt Präsenz beim Verlassen auf und zeigt Einladungen nur der eingeladenen Person', () => {
  const HOG = setup(), received = [], cleared = [], user = { getUserId: () => 7 };
  const registry = HOG.core.createGameRegistry({ clear: who => cleared.push(who), playing() {} });
  const open = { id: 'schach-1', private: false, players: ['Alex'], playerCount: 1, maxPlayers: 2 }, invitation = { ...open, id: 'schach-2', private: true };
  registry.register({ id: 'schach', catalog: { title: 'Schach' }, eventPrefixes: ['hog:schach:'], onEventReceived: (who, type) => received.push(type), onUserLeft() {}, activeGameCount: () => 2,
    lobby: { getOpenGames: viewer => viewer === user ? [open, invitation] : [open] } });
  assert.equal(registry.onEventReceived(user, 'hog:unbekannt:zug', {}, {}), false);
  assert.equal(registry.onEventReceived(user, 'hog:schach:zug', {}, {}), true);
  assert.deepEqual(received, ['hog:schach:zug']); assert.equal(registry.hasActiveGames(), true);
  registry.onUserLeft(user); assert.deepEqual(cleared, [user]);
  assert.deepEqual(plain(registry.openLobbies({})).map(entry => entry.id), ['schach-1']);
  assert.deepEqual(plain(registry.openLobbies(user)).map(entry => entry.id), ['schach-1', 'schach-2']);
});

test('Nicklisten-Präsenz entfernt genau die gesetzten Bildpfade, auch nach Neustart, und bleibt bei Popup-Ersatz', () => {
  const calls = [], store = persistence(), user = { getUserId: () => 7, getPersistence: () => store,
    addNicklistIcon: image => calls.push('+' + image), removeNicklistIcon: image => calls.push('-' + image) };
  let revision = 0;
  const first = setup({ KnuddelsServer: { getFullImagePath: asset => asset + '?rev=' + (++revision) } }).core.createNicklistGamePresence();
  first.lobby(user, 'billiard'); calls.length = 0;
  assert.equal(first.clear(user), true);
  assert.deepEqual(calls, ['-assets/nicklist/lobby.png?rev=2', '-assets/nicklist/billiard.png?rev=1']);
  const content = { addCloseListener(callback) { this.close = callback; } };
  first.playing(user, 'knuno', { getAppContent: () => content }); calls.length = 0;
  content.close(user, content, true); assert.deepEqual(calls, [], 'Ein Popup-Ersatz behält die Präsenz.');
  const restarted = setup().core.createNicklistGamePresence();
  restarted.playing(user, 'schach');
  assert.deepEqual(calls, ['-assets/nicklist/knuno.png?rev=3', '+https://hog.example/assets/nicklist/schach.png']);
});
