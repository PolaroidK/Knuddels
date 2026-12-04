// Spieleigene Knuddelversi-Regeln: Startaufstellung, Umdrehen, verbotene Felder und Eckenwahl des Computers.
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, start } = require('../../hilfen/spiele/reversi.fixture');
const { plain } = require('../../hilfen/backend');

test('beginnt mit vier Knuddeln, vier möglichen Zügen und der gewählten Spielerfarbe', () => {
  const { board, match, game, notice } = start(undefined, { id: 1, nick: 'Alex', colour: 'orange' }), view = match.snapshot(game);
  assert.deepEqual([board.score(game.board, 1), board.score(game.board, 2)], [2, 2]);
  assert.equal(view.legalMoves.length, 4); assert.equal(view.turn, 'you');
  assert.deepEqual([view.player.colour, view.opponent.colour], ['orange', 'blue']); assert.match(notice, /Orange/);
});

test('dreht eingeschlossene gegnerische Knuddel um und übergibt an den Computer', () => {
  const { match, game } = start(), result = match.move('1', 2, 3);
  assert.deepEqual([game.board[2][3], game.board[3][3], result.game.turn], [1, 1, 2]);
});

test('verweigert Felder ohne Einschluss und besetzte Felder', () => {
  const { match } = start();
  for (const [row, column] of [[0, 0], [3, 3]]) assert.match(match.move('1', row, column).error, /keinen Knuddel/);
});

test('der Computer bevorzugt eine freie Ecke', () => {
  const { board, computer } = setup(), field = board.create();
  field[0][1] = 1; field[0][2] = 2;
  assert.deepEqual(plain(computer.choose(field, 2)), { row: 0, column: 0, flips: 1 });
});
