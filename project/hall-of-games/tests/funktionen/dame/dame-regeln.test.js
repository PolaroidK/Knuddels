// Spieleigene Dame-Regeln: Aufstellung, Schlagpflicht mit Kette, Krönung und Damenschritte.
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, start } = require('../../hilfen/spiele/dame.fixture');
const { plain } = require('../../hilfen/backend');

const clear = board => board.fill(0);

test('baut je Seite zwölf Steine auf den dunklen Feldern auf und eröffnet ohne Schlagzug', () => {
  const { board, game } = start();
  assert.equal(board.count(game.board, 1), 12); assert.equal(board.count(game.board, -1), 12);
  assert.deepEqual([game.board[0], game.board[1], game.board[40], game.board[41]], [-1, 0, 0, 1]);
  const moves = board.legal(game.board, 1);
  assert.equal(moves.length, 7); assert.ok(moves.every(move => move.capture === null));
});

test('erzwingt das Schlagen und setzt die Schlagkette mit demselben Stein fort', () => {
  const { board, match, game } = start(); clear(game.board);
  Object.assign(game.board, { 42: 1, 35: -1, 21: -1, 9: -1 });
  assert.deepEqual(plain(board.legal(game.board, 1)), [{ from: 42, to: 28, capture: 35 }]);
  assert.equal(match.move('a', 42, 28).chain, true);
  assert.deepEqual(plain(match.snapshot(game, 'a').legal), [{ from: 28, to: 14, capture: 21 }]);
  assert.match(match.move('a', 42, 33).error, /weiterschlagen/);
  assert.equal(match.move('a', 28, 14).error, undefined);
  assert.deepEqual([game.board[35], game.board[21], game.turn], [0, 0, 'b']);
});

test('krönt auf der gegnerischen Grundreihe und lässt Damen in alle Diagonalen ziehen', () => {
  const { match, game } = start(); clear(game.board); game.board[10] = 1; game.board[49] = -1;
  assert.equal(match.move('a', 10, 1).error, undefined);
  assert.equal(game.board[1], 2); assert.equal(game.last.crowned, true);
  const { board } = setup(), field = Array(64).fill(0); field[27] = 2;
  assert.deepEqual(plain(board.legal(field, 1)).map(move => move.to).sort((a, b) => a - b), [18, 20, 34, 36]);
});
