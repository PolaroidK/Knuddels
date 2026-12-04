// Spieleigene 8-Ball-Regeln mit festen, vom Client gemeldeten Stoßergebnissen.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start, shoot, outcome, cueBall } = require('../../hilfen/spiele/billiard.fixture');
const { plain } = require('../../hilfen/backend');

const CUE = { dx: 1, dy: 0, power: 70 };
// Nur noch die Sieben vor der Acht: Gruppen stehen fest, eins bis sechs sind versenkt.
function lastBall(state) {
  Object.assign(state.game, { breakShot: false, groups: { 1: 'voll', 2: 'halb' } });
  [1, 2, 3, 4, 5, 6].forEach(ball => { state.game.onTable[ball] = false; });
}
const pocket = (state, ball, at) => { shoot(state); return state.match.finishShot('1', { ...outcome(state.game, ball, [ball]), pockets: { [ball]: at } }); };

test('weist nach dem ersten korrekten Loch die Gruppen zu und lässt die Person am Tisch', () => {
  const state = start(); state.game.breakShot = false; shoot(state);
  const result = state.match.finishShot('1', { ...outcome(state.game, 1, [1]), pockets: { 1: 0 } });
  assert.deepEqual(plain(result.game.groups), { 1: 'voll', 2: 'halb' });
  assert.equal(result.game.turn, '1'); assert.match(result.notice, /Alex: Volle · Bea: Halbe/);
  assert.equal(state.match.snapshot(result.game, '1').remaining.voll, 6);
});

test('wertet Fouls, Anstoß und Zeitablauf regelgerecht', () => {
  for (const [label, prepare, report, expected] of [
    ['Stoß ohne Objektball', () => {}, game => outcome(game, null), { turn: '2', ballInHand: '2', notice: /Foul.*freie Platzierung/ }],
    ['trockener Anstoß', () => {}, game => ({ ...outcome(game, 1), railBalls: [1, 2, 3] }), { turn: '2', ballInHand: null, breakShot: false, notFoul: true }],
    ['Bande nach Objektball', state => { state.game.breakShot = false; }, game => ({ ...outcome(game, 1), railBalls: [1, 2, 3, 4] }), { turn: '2', ballInHand: null, notFoul: true }],
    ['versenkter Anstoß', () => {}, game => outcome(game, 1, [1]), { turn: '1', ballInHand: null, notice: /bleibst am Tisch/ }],
  ]) {
    const state = start(); prepare(state); shoot(state);
    const result = state.match.finishShot('1', report(state.game));
    for (const key of ['turn', 'ballInHand', 'breakShot']) if (key in expected) assert.equal(result.game[key], expected[key], label + ': ' + key);
    if (expected.notice) assert.match(result.notice, expected.notice, label);
    if (expected.notFoul) assert.doesNotMatch(result.notice, /Foul/, label);
  }
  const timed = start(); timed.game.turnDeadline = timed.clock.now() - 1;
  const expired = timed.match.timeout(timed.game);
  assert.equal(expired.game.ballInHand, '2'); assert.match(expired.notice, /Zeit abgelaufen/);
});

test('lässt nach versenkter Acht beim Anstoß zwischen Neuaufbau und Wiedereinsetzen wählen', () => {
  const state = start(); shoot(state);
  state.match.finishShot('1', outcome(state.game, 8, [8]));
  assert.equal(state.game.phase, 'active'); assert.equal(state.game.onTable[8], false);
  assert.deepEqual(plain(state.match.snapshot(state.game, '1').breakChoice.actions), ['rerack', 'spot-eight']);
  const choice = state.match.resolveBreakChoice('1', 'rerack');
  assert.equal(choice.game.onTable[8], true); assert.equal(choice.game.breakShot, true);
});

test('verlangt mit aktivierter Gegenloch-Regel die Acht im markierten Loch', () => {
  for (const [hole, winner] of [[5, '1'], [0, '2']]) {
    const state = start('billiard', { settings: { eightOpposite: true } }); lastBall(state);
    pocket(state, 7, 0);
    assert.equal(state.match.snapshot(state.game, '1').eightTarget, 5);
    assert.equal(pocket(state, 8, hole).game.winner, winner, 'Acht in Loch ' + hole);
  }
});

test('schützt den Stoßablauf vor fremden Personen, versetzter Weißer und Zeitablauf beim Rollen', () => {
  const state = start(), cue = cueBall(state.game);
  assert.match(state.match.startShot('1', { ...CUE, cueX: cue.x - .03, cueY: cue.y }).error, /freier Platzierung/);
  assert.match(state.match.startShot('2', { ...CUE, cueX: cue.x, cueY: cue.y }).error, /nicht am Zug/);
  shoot(state);
  assert.match(state.match.finishShot('2', outcome(state.game, 1)).error, /nicht aktiv/);
  assert.match(state.match.timeout(state.game).error, /nicht abgelaufen/);
  assert.equal(state.game.turn, '1'); assert.equal(state.game.rolling, true);
});
