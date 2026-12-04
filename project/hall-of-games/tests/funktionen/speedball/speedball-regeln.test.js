// Sonderregeln von Speedball: Solo-8-Ball gegen eine Gesamtzeit mit Zeitstrafe statt Zugabgabe.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('../../hilfen/spiele/speedball.fixture');
const { shoot, outcome } = require('../../hilfen/spiele/billiard.fixture');

test('startet als Solo-8-Ball mit drei Minuten und endet ohne Gewinn, sobald die Zeit abläuft', () => {
  const state = start(), view = state.match.snapshot(state.game, '1');
  assert.deepEqual([state.game.solo, view.variant, view.opponent.nick, view.speedballLimit, view.turn], [true, 'speedball', 'Zeitjagd', 180000, 'you']);
  state.clock.advance(60000);
  assert.equal(state.match.snapshot(state.game, '1').speedballRemaining, 120000);
  assert.equal(state.match.expire(state.game).game.phase, 'finished');
  assert.equal(state.match.snapshot(state.game, '1').winner, 'opponent');
});

test('zieht bei einem Foul fünf Sekunden ab und lässt die Person mit freier Platzierung weiterspielen', () => {
  const state = start(), before = state.game.deadline; shoot(state);
  state.match.finishShot('1', outcome(state.game, null));
  assert.deepEqual([state.game.turn, state.game.deadline, state.game.ballInHand], ['1', before - 5000, '1']);
});
