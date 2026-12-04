// Spieleigene Knuddelmerkmale-Regeln: Figur vorgeben, setzen und Reihen mit gemeinsamem Merkmal.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('../../hilfen/spiele/knuddelmerkmale.fixture');
const { plain } = require('../../hilfen/backend');

test('16 eindeutige Figuren: wer wählt, gibt vor; die andere Person setzt und wählt danach', () => {
  const { match, game } = start();
  assert.equal(game.available.length, 16);
  assert.equal(match.choose('b', 0).error, 'Diese Figur ist nicht verfügbar.');
  assert.equal(match.choose('a', 3).error, undefined); assert.deepEqual([game.phase, game.turn], ['place', 'b']);
  assert.equal(match.snapshot(game, 'a').legal, null);
  assert.deepEqual(plain(match.snapshot(game, 'b').legal.fields), Array.from({ length: 16 }, (_, index) => index));
  assert.equal(match.place('b', 0).error, undefined);
  assert.deepEqual([game.board[0], game.available.length, game.phase, game.turn], [3, 15, 'choose', 'b']);
  game.phase = 'place'; game.turn = 'a'; game.pendingPiece = 5;
  assert.match(match.place('a', 0).error, /nicht frei/);
});

test('vier Figuren mit gemeinsamem Merkmal in einer Reihe gewinnen', () => {
  const { match, game } = start();
  game.board = [0, 2, 4, null].concat(Array(12).fill(null));
  game.available = game.available.filter(piece => ![0, 2, 4].includes(piece));
  Object.assign(game, { phase: 'place', turn: 'a', pendingPiece: 6 });
  assert.equal(match.place('a', 3).finished, true);
  assert.equal(game.winner, 'a'); assert.match(game.reason, /hell/);
});
