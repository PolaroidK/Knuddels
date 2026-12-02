// Sonderregeln von 9-Ball: Diamantrack, niedrigste Kugel zuerst, Neun gewinnt nur regelkonform.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('../../hilfen/spiele/nine-ball.fixture');
const { shoot, outcome } = require('../../hilfen/spiele/billiard.fixture');
const { plain } = require('../../hilfen/backend');

test('legt ein Diamantrack mit der Eins vorn und der Neun im Zentrum an', () => {
  const { game } = start(), byId = Object.fromEntries(game.board.balls.map(ball => [ball.id, ball]));
  assert.equal(game.board.balls.length, 10); assert.ok(byId[1].x < byId[9].x); assert.equal(byId[9].y, .57125);
  const columns = {};
  for (const ball of game.board.balls.filter(ball => ball.id !== 'cue')) columns[ball.x.toFixed(6)] = (columns[ball.x.toFixed(6)] || 0) + 1;
  assert.deepEqual(Object.keys(columns).sort((a, b) => a - b).map(x => columns[x]), [1, 2, 3, 2, 1]);
});

test('verlangt nach jedem korrekten Stoß die niedrigste verbleibende Kugel', () => {
  const state = start(); shoot(state);
  state.match.finishShot('1', outcome(state.game, 1, [1]));
  const view = state.match.snapshot(state.game, '1');
  assert.equal(view.lowestBall, 2); assert.deepEqual(plain(view.yourBalls), [{ id: 2, onTable: true }]); assert.equal(state.game.turn, '1');
});

test('wertet die Neun nach regelkonformem Kombinationsstoß als Sieg und setzt sie nach einem Foul wieder auf', () => {
  for (const [firstBall, phase, winner] of [[1, 'finished', '1'], [2, 'active', null]]) {
    const state = start(); shoot(state);
    const result = state.match.finishShot('1', { ...outcome(state.game, firstBall, [9]), railBalls: [firstBall] });
    assert.equal(result.game.phase, phase); assert.equal(result.game.winner, winner);
    if (phase === 'active') { assert.equal(result.game.onTable[9], true); assert.equal(result.game.ballInHand, '2'); }
    else assert.match(result.notice, /Neun korrekt/);
  }
});
