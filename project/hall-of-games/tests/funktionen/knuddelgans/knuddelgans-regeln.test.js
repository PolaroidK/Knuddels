// Spieleigene Knuddelgans-Regeln: Brettfelder, Gänse, Ereignisfelder, Wartefelder, Tausch, Rückprall und erste Neun.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start, turn } = require('../../hilfen/spiele/knuddelgans.fixture');

// Würfelt für eine Person ab einer Ausgangsposition (ohne Erstwurfregel).
function rollFrom(state, entry, position, dice) {
  entry.position = position; entry.firstRoll = false; turn(state.game, entry);
  return state.match.roll(entry.id, dice);
}

test('definiert dreizehn Gänse, sieben Ereignisfelder und das Ziel 63', () => {
  const { rules } = start();
  assert.equal(rules.finish, 63); assert.equal(rules.geese.length, 13);
  [5, 9, 14, 18, 23, 27, 32, 36, 41, 45, 50, 54, 59].forEach(field => assert.equal(rules.type(field), 'goose'));
  assert.deepEqual([6, 19, 31, 42, 52, 58, 63].map(field => rules.type(field)), ['bridge', 'inn', 'well', 'maze', 'prison', 'death', 'goal']);
});

test('eine Gans zieht dieselbe Augenzahl erneut und die Person behält den Zug', () => {
  const state = start(), first = state.game.players[0];
  state.match.roll(first.id, [2, 3]);
  assert.equal(first.position, 10); assert.equal(state.game.players[state.game.turnIndex], first);
  assert.ok(state.game.events.some(event => event.type === 'gooseMove'));
});

test('Ereignisfelder und Gans-Folgezüge enden auf ihrem festen Ziel', () => {
  // [Ausgangsfeld, Würfel, Zielfeld, auszusetzende Runden]
  for (const [from, dice, target, skip] of [[1, [2, 3], 12, 1], [14, [2, 3], 19, 1], [37, [2, 3], 30, 0], [53, [2, 3], 1, 0], [23, [1, 3], 31, 0], [30, [5, 6], 52, 0]]) {
    const state = start(), first = state.game.players[0];
    rollFrom(state, first, from, dice);
    assert.equal(first.position, target, `von ${from} mit ${dice}`); assert.equal(first.skipTurns, skip, `von ${from} mit ${dice}`);
  }
});

test('Brunnen und Gefängnis halten fest, bis eine andere Figur ankommt; unauflösbares Warten endet unentschieden', () => {
  for (const field of [31, 52]) {
    const state = start(), [a, b] = state.game.players;
    a.position = field; a.firstRoll = false;
    assert.ok(state.match.roll(a.id, [2, 3]).error); assert.equal(a.position, field);
    rollFrom(state, b, field - 5, [2, 3]);
    assert.equal(b.position, field); assert.equal(a.position, field - 5);
  }
  const state = start(), [a, b] = state.game.players;
  rollFrom(state, b, 26, [2, 3]); assert.equal(b.position, 31);
  rollFrom(state, a, 47, [2, 3]);
  assert.equal(state.game.phase, 'finished'); assert.equal(state.game.winner, null); assert.equal(state.game.endReason, 'blocked');
});

test('tauscht auf gewöhnlichen Feldern die Plätze und prallt am Ziel zurück', () => {
  const state = start(), [first, second] = state.game.players;
  first.position = 20; rollFrom(state, second, 15, [2, 3]);
  assert.equal(second.position, 20); assert.equal(first.position, 15);
  rollFrom(state, second, 61, [4, 5]);
  assert.equal(second.position, 56); assert.match(state.game.events.filter(event => event.type === 'move').at(-1).notice, /prallt/);
});

test('eine Neun im ersten Wurf springt je nach Würfelpaar auf Feld 26 oder 53', () => {
  for (const [dice, target] of [[[3, 6], 26], [[4, 5], 53]]) {
    const state = start(), first = state.game.players[0];
    state.match.roll(first.id, dice);
    assert.equal(first.position, target); assert.ok(state.game.events.some(event => event.type === 'firstNine'));
  }
});

test('die Brettbewegung kennt alle 63 Felder und läuft beim Labyrinth rückwärts', () => {
  const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
  const app = path.resolve(__dirname, '../../../src/client/games/knuddelgans/app'), page = { window: {} };
  for (const file of ['knuddelgans-field-coordinates.js', 'knuddelgans-motion.js']) vm.runInNewContext(fs.readFileSync(path.join(app, file), 'utf8'), page);
  const { HogGansFieldCoordinates: fields, HogGansMotion: motion } = page.window;
  assert.equal(fields.length, 63);
  assert.deepEqual(Array.from(motion.steps(5, 9)), [6, 7, 8, 9]);
  assert.deepEqual(Array.from(motion.steps(42, 30)), [41, 40, 39, 38, 37, 36, 35, 34, 33, 32, 31, 30]);
});
