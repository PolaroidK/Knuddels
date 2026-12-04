// Spieleigene 4-Knuddel-Regeln: Schwerkraft, Viererreihe, gesperrte Spalten und Computerentscheidungen.
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, start } = require('../../hilfen/spiele/four-knuddel.fixture');

test('setzt jeden Knuddel auf den niedrigsten freien Platz und weist fremde oder volle Spalten ab', () => {
  const { match, game } = start();
  match.drop(1, 3); match.drop(2, 3);
  assert.deepEqual([game.board[5][3], game.board[4][3]], [1, 2]);
  assert.match(match.drop(1, 7).error, /Spalte/);
  for (let index = 0; index < 4; index += 1) match.drop(game.turn, 0);
  match.drop(game.turn, 0); match.drop(game.turn, 0);
  assert.match(match.drop(game.turn, 0).error, /voll/);
});

test('beendet die Partie mit vier verbundenen Knuddeln und markiert die Gewinnreihe', () => {
  const { match, game } = start();
  [0, 1, 2, 3].forEach((column, index) => { match.drop(1, column); if (index < 3) match.drop(2, 6); });
  assert.deepEqual([game.phase, game.winner, game.winning.length], ['finished', '1', 4]);
  assert.equal(match.snapshot(game, 1).winner, 'you');
});

test('der Computer gewinnt sofort, blockiert eine Gewinnreihe und meidet volle Spalten', () => {
  const cases = [
    ['eigene Dreierreihe', { 0: 2, 1: 2, 2: 2 }, 3],
    ['gegnerische Dreierreihe', { 0: 1, 1: 1, 2: 1 }, 3],
  ];
  for (const [label, bottom, expected] of cases) {
    const { computer, game } = start(); game.players[1].computer = true;
    Object.entries(bottom).forEach(([column, token]) => { game.board[5][column] = token; });
    assert.equal(computer.chooseColumn(game, 'easy'), expected, label);
  }
  const { computer, game } = start(); game.players[1].computer = true;
  for (let row = 0; row < 6; row += 1) game.board[row][3] = row % 2 ? 1 : 2;
  assert.notEqual(computer.chooseColumn(game, 'medium'), 3);
});

test('Computerpartien losen den Beginn aus und speichern die Stufe ohne das Brett zu ändern', () => {
  const computerStarts = setup({ random: () => 0.25 }).match.startComputer({ id: 1, nick: 'Alex', colour: 'red' }, { level: 'hard' }).game;
  const humanStarts = setup({ random: () => 0.75 }).match.startComputer({ id: 2, nick: 'Bea', colour: 'yellow' }, { level: 'medium' }).game;
  assert.equal(computerStarts.players[0].computer, true); assert.equal(humanStarts.players[0].computer, false);
  assert.deepEqual([computerStarts.computerLevel, computerStarts.players[0].nick], ['hard', 'Mika (KI, schwer)']);
});
