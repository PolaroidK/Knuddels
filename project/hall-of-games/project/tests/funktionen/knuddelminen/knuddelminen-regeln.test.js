// Spieleigene Knuddelminen-Regeln: sicherer Erstklick, Aufdecken, Markieren, getrennte Duellfelder und Wertung.
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, start, reveal } = require('../../hilfen/spiele/knuddelminen.fixture');

const mine = (game, id) => game.players.find(entry => entry.id === id).board.cells.findIndex(cell => cell.mine);

test('der erste Klick bleibt mit Nachbarn minenfrei, leere Felder decken nur direkte Nachbarn auf', () => {
  const { board } = setup();
  const field = board.create(8, 8, 10, 27);
  for (const index of [27, 18, 19, 20, 26, 28, 34, 35, 36]) assert.equal(field.cells[index].mine, false);
  assert.equal(field.cells.filter(cell => cell.mine).length, 10);
  const open = setup({ random: () => 0.99 }).board, empty = open.create(8, 8, 10, 0), result = open.reveal(empty, 0);
  assert.deepEqual([result.exploded, result.changed, empty.cells[10].revealed], [false, 4, false]);
});

test('Markieren ist erst nach der ersten Aufdeckung möglich', () => {
  const { match, game } = start();
  assert.match(match.flag('a', 0, 0).error, /zuerst ein Feld/);
  assert.equal(game.players[0].board, null);
});

test('jede Brettgröße lässt sich vollständig räumen und sperrt danach weitere Eingaben', () => {
  for (const difficulty of ['easy', 'normal', 'hard']) {
    const state = start({ random: () => 0.37 }, [{ id: 'a', nick: 'Alex' }], difficulty), { match, game } = state;
    assert.equal(match.reveal('a', 0, 0).error, undefined);
    game.players[0].board.cells.forEach((cell, index) => { if (!cell.mine && !cell.revealed) assert.equal(reveal(state, 'a', index).error, undefined); });
    assert.deepEqual([game.phase, game.winner, game.result.outcome], ['finished', 'a', 'cleared']);
    assert.ok(match.reveal('a', 0, 0).error); assert.ok(match.flag('a', 0, 1).error);
  }
});

test('im Duell hat jede Person ein eigenes verdecktes Feld; Aufgabe wertet die sicheren Felder', () => {
  let tick = 0;
  const { match, game } = start({ clock: () => ++tick });
  assert.equal(match.reveal('a', 3, 3).error, undefined);
  assert.notEqual(game.players[0].board, game.players[1].board);
  assert.equal(match.snapshot(game, 'a').opponent.board, null);
  const result = match.resign('b');
  assert.deepEqual([result.finished, game.winner, game.players[0].safeRevealed, game.ranking[0].total], [true, 'a', 54, 54]);
});

test('Punktgleichheit entscheidet die frühere Abschlusszeit, nur gleiche Zeit ergibt ein Unentschieden', () => {
  for (const [first, second, winner] of [['a', 'b', 'a'], ['b', 'a', 'b'], [null, null, null]]) {
    let tick = 1000;
    const state = start({ clock: () => tick }), { match, game } = state;
    match.reveal('a', 3, 3); match.reveal('b', 3, 3);
    for (const id of first ? [first, second] : ['a', 'b']) { if (first) tick += 1000; reveal(state, id, mine(game, id)); }
    assert.equal(game.phase, 'finished'); assert.equal(game.winner, winner);
    if (winner) assert.equal(game.ranking[0].id, winner);
  }
});
