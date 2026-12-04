// Spieleigene Knuddelleiter-Regeln: feste Leitern und Rutschwege, exakter Zieleinlauf und Ende nach Aufgaben.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('../../hilfen/spiele/knuddelleiter.fixture');
const { plain } = require('../../hilfen/backend');

const ROUTES = [[3, 22, 'ladder'], [18, 46, 'ladder'], [41, 79, 'ladder'], [71, 92, 'ladder'], [17, 6, 'chute'], [48, 26, 'chute'], [74, 53, 'chute'], [97, 76, 'chute']];

test('jede der acht Leitern und Rutschen wirkt genau auf ihrem Feld des 100-Felder-Bretts', () => {
  const { board } = start();
  assert.equal(board.finish, 100); assert.equal(board.routes().length, 8); assert.equal(board.route(1), null);
  for (const [from, to, type] of ROUTES) {
    const state = start(), first = state.game.players[0];
    assert.deepEqual(plain(board.route(from)), { from, to, type });
    first.position = from - 1; state.match.roll(first.id, 1);
    assert.equal(first.position, to); const transition = state.game.lastTransition;
    assert.deepEqual([transition.from, transition.to, transition.type], [from, to, type], `Feld ${from}`);
  }
});

test('alle starten auf Feld null und das Ziel verlangt exakt die 100', () => {
  const state = start(3), first = state.game.players[0];
  assert.deepEqual(state.game.players.map(entry => entry.position), [0, 0, 0]);
  first.position = 99; state.match.roll(first.id, 4);
  assert.equal(first.position, 99); assert.equal(state.game.phase, 'roll'); assert.match(state.game.notice, /über Feld 100 hinausziehen/);
  state.game.turnIndex = 0; state.match.roll(first.id, 1);
  assert.equal(first.position, 100); assert.equal(state.game.phase, 'finished'); assert.equal(state.game.winner, first.id);
});

test('nach Aufgabe aller bis auf eine Person gewinnt die verbliebene', () => {
  const state = start(3), [first, second, third] = state.game.players;
  state.match.resign(first.id); assert.equal(state.game.phase, 'roll');
  state.match.resign(second.id);
  assert.equal(state.game.phase, 'finished'); assert.equal(state.game.winner, third.id);
  assert.equal(state.match.snapshot(state.game, first.id).resigned, true);
});
