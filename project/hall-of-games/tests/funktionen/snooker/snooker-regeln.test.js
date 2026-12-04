// Sonderregeln von Snooker: Aufbau, Rot-Farbe-Folge, Fouls und Schlussfarben.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('../../hilfen/spiele/snooker.fixture');
const { shoot, outcome } = require('../../hilfen/spiele/billiard.fixture');

const play = (state, firstBall, pocketed = []) => { shoot(state); return state.match.finishShot(state.game.turn, outcome(state.game, firstBall, pocketed)); };
const clearReds = (game, keep) => Object.keys(game.onTable).filter(id => id.startsWith('red-') && id !== keep).forEach(id => { game.onTable[id] = false; });

test('legt fünfzehn Rote und sechs Farben überschneidungsfrei mit der Weißen hinter der Baulklinie auf', () => {
  const { game } = start(), radius = .028575 * 1.15, balls = game.board.balls, byId = id => balls.find(ball => ball.id === id);
  assert.equal(balls.filter(ball => String(ball.id).startsWith('red-')).length, 15); assert.equal(balls.length, 22);
  assert.ok(byId('black').x > byId('pink').x); assert.ok(byId('cue').x < .635);
  balls.forEach((ball, index) => balls.slice(index + 1).forEach(other => assert.ok(Math.hypot(ball.x - other.x, ball.y - other.y) >= radius * 2, `${ball.id} überlagert ${other.id}`)));
});

test('wertet Rot und Farbe, setzt die Farbe zurück und ahndet falschen Erstkontakt mit mindestens vier Punkten', () => {
  const state = start();
  assert.equal(play(state, 'red-1', ['red-1']).game.scores['1'], 1); assert.equal(state.game.expected, 'colour');
  play(state, 'black', ['black']);
  assert.deepEqual([state.game.scores['1'], state.game.expected, state.game.onTable.black, state.game.turn], [8, 'red', true, '1']);
  const fouled = start(), turn = play(fouled, 'black');
  assert.equal(turn.game.scores['2'], 7); assert.equal(turn.game.turn, '2'); assert.match(turn.notice, /Foul/);
});

test('beginnt nach Fehlstoß, Foul oder Zeitablauf mit Rot beziehungsweise nach der letzten Roten mit Gelb', () => {
  for (const [ending, last, expected] of [['miss', false, 'red'], ['foul', false, 'red'], ['timeout', false, 'red'], ['miss', true, 'yellow']]) {
    const state = start(); if (last) clearReds(state.game, 'red-1');
    play(state, 'red-1', ['red-1']);
    if (ending === 'timeout') state.match.timeout(state.game); else play(state, ending === 'foul' ? 'red-2' : last ? 'blue' : 'yellow');
    assert.deepEqual([state.game.turn, state.game.expected], ['2', expected], `${ending}${last ? ' nach letzter Roter' : ''}`);
  }
});

test('räumt nach der letzten Roten die Farben von Gelb bis Schwarz ab und beendet den Frame', () => {
  const state = start(); clearReds(state.game); state.game.expected = 'yellow';
  for (const ball of ['yellow', 'green', 'brown', 'blue', 'pink', 'black']) play(state, ball, [ball]);
  assert.deepEqual([state.game.phase, state.game.winner, state.game.scores['1']], ['finished', '1', 27]);
});
