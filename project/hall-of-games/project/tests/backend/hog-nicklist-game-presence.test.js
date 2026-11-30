const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const file = path.resolve(__dirname, '..', '..', 'src', 'backend', 'core', 'HogNicklistGamePresence.js');
function load(resolveImage) {
  const calls = [], context = { HOG: { core: {} }, KnuddelsServer: { getFullImagePath: resolveImage || ((asset) => 'https://hog.example/' + asset) } };
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), context, { filename: file });
  return { calls, presence: context.HOG.core.createNicklistGamePresence() };
}
function user(id, calls, persistence) {
  return { getUserId: () => id, getPersistence: () => persistence, addNicklistIcon: (image, width) => calls.push({ action: 'add', image, width }), removeNicklistIcon: (image) => calls.push({ action: 'remove', image }) };
}
function persistence() {
  const values = {};
  return { getObject: (key, fallback) => Object.prototype.hasOwnProperty.call(values, key) ? values[key] : fallback, setObject: (key, value) => { values[key] = JSON.parse(JSON.stringify(value)); } };
}

test('zeigt in einer wartenden Lobby das Lobby- und das konkrete Spielsymbol', () => {
  const { calls, presence } = load(), alex = user(7, calls);
  presence.lobby(alex, 'billiard');
  assert.deepEqual(calls.slice(-2), [
    { action: 'add', image: 'https://hog.example/assets/nicklist/lobby.png', width: 16 },
    { action: 'add', image: 'https://hog.example/assets/nicklist/billiard.png', width: 16 }
  ]);
});

test('entfernt beim Spielstart nur das Lobbyzeichen und behält das passende Spielmotiv', () => {
  const { calls, presence } = load(), alex = user(7, calls);
  presence.lobby(alex, 'schach'); calls.length = 0;
  presence.playing(alex, 'schach');
  assert.deepEqual(calls, [{ action: 'remove', image: 'https://hog.example/assets/nicklist/lobby.png' }]);
});

test('räumt nach Partieende ausschließlich die Präsenz des beendeten Spiels auf', () => {
  const { calls, presence } = load(), alex = user(7, calls), bea = user(8, calls);
  presence.playing(alex, 'knuno'); presence.playing(bea, 'knuno'); calls.length = 0;
  presence.clearPlayers([{ id: 7 }, { id: 8 }], 'knuno');
  assert.deepEqual(calls, [
    { action: 'remove', image: 'https://hog.example/assets/nicklist/knuno.png' },
    { action: 'remove', image: 'https://hog.example/assets/nicklist/knuno.png' }
  ]);
});

test('entfernt immer genau die zuvor gesetzten Bildpfade', () => {
  let revision = 0;
  const { calls, presence } = load((asset) => 'https://hog.example/' + asset + '?rev=' + (++revision)), alex = user(7, calls);
  presence.lobby(alex, 'billiard'); calls.length = 0;
  presence.clear(alex);
  assert.deepEqual(calls, [
    { action: 'remove', image: 'https://hog.example/assets/nicklist/lobby.png?rev=2' },
    { action: 'remove', image: 'https://hog.example/assets/nicklist/billiard.png?rev=1' }
  ]);
});

test('räumt die Spielpräsenz beim Schließen des zugehörigen Popups auf', () => {
  const { calls, presence } = load(), alex = user(7, calls), content = { addCloseListener(callback) { this.close = callback; } }, session = { getAppContent: () => content };
  presence.playing(alex, 'schach', session); calls.length = 0;
  content.close(alex, content, false);
  assert.deepEqual(calls, [{ action: 'remove', image: 'https://hog.example/assets/nicklist/schach.png' }]);
});

test('behält die Präsenz bei einem Popup-Ersatz bei', () => {
  const { calls, presence } = load(), alex = user(7, calls), content = { addCloseListener(callback) { this.close = callback; } }, session = { getAppContent: () => content };
  presence.playing(alex, 'schach', session); calls.length = 0;
  content.close(alex, content, true);
  assert.deepEqual(calls, []);
});

test('sendet ohne gemerkten Spielzustand keinen Nicklisten-Aufruf', () => {
  const { calls, presence } = load(), alex = user(7, calls);
  assert.equal(presence.clear(alex), false);
  assert.deepEqual(calls, []);
});

test('setzt ein neues Spielsymbol ohne eine Löschlawine', () => {
  const { calls, presence } = load(), alex = user(7, calls);
  presence.playing(alex, 'billiard');
  assert.deepEqual(calls, [{ action: 'add', image: 'https://hog.example/assets/nicklist/billiard.png', width: 16 }]);
});

test('räumt nach einem App-Update ausschließlich das zuvor gespeicherte HOG-Icon auf', () => {
  const store = persistence(), first = load(), alex = user(7, first.calls, store);
  first.presence.playing(alex, 'knuno');
  const restarted = load(), returningAlex = user(7, restarted.calls, store);
  restarted.presence.playing(returningAlex, 'billiard');
  assert.deepEqual(restarted.calls, [
    { action: 'remove', image: 'https://hog.example/assets/nicklist/knuno.png' },
    { action: 'add', image: 'https://hog.example/assets/nicklist/billiard.png', width: 16 }
  ]);
});
