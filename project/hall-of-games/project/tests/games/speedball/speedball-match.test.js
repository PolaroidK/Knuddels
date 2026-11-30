const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function setup() {
  const root = path.resolve(__dirname, '..', '..', '..', 'src', 'backend');
  const context = { HOG: { core: { random: { index: () => 0 } }, game: {} }, Date, Math, isFinite };
  ['shared/pool/physics/pool-geometry.js', 'shared/pool/physics/pool-physics-core.js', 'shared/pool/domain/PoolBoardState.js', 'shared/pool/domain/PoolShotRules.js', 'games/billiard/domain/EightBallPocketRule.js', 'games/billiard/domain/EightBallSnapshot.js', 'games/billiard/domain/EightBallGroupNotice.js', 'games/billiard/domain/EightBallGameState.js', 'games/billiard/domain/EightBallShotResolver.js', 'games/speedball/domain/SpeedballMatch.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file }));
  return context.HOG.game.createSpeedballMatch();
}

test('startet Speedball als Solo-8-Ball mit einer dreiminütigen Gesamtzeit', () => {
  const match = setup(), game = match.enter('1', 'Alex').game, snapshot = match.snapshot(game, '1');
  assert.equal(game.solo, true); assert.equal(snapshot.variant, 'speedball'); assert.equal(snapshot.opponent.nick, 'Zeitjagd'); assert.equal(snapshot.speedballLimit, 180000); assert.equal(snapshot.turn, 'you');
});

test('zieht bei einem Foul Zeit ab und lässt den Spieler weiterspielen', () => {
  const match = setup(), game = match.enter('1', 'Alex').game, before = game.deadline, cue = game.board.balls.filter((ball) => ball.id === 'cue')[0];
  assert.ok(match.startShot('1', { dx: 1, dy: 0, power: 40, cueX: cue.x, cueY: cue.y }).game);
  match.finishShot('1', { board: { balls: game.board.balls.map((ball) => ({ id: ball.id, x: ball.x, y: ball.y })) }, pocketed: [], railBalls: [], firstContact: 8, scratch: false });
  assert.equal(game.turn, '1'); assert.equal(game.deadline, before - 5000); assert.equal(game.ballInHand, '1');
});

test('beendet Speedball ohne Gewinner, sobald die Gesamtzeit abläuft', () => {
  const match = setup(), game = match.enter('1', 'Alex').game, result = match.expire(game);
  assert.equal(result.game.phase, 'finished'); assert.equal(match.snapshot(game, '1').winner, 'opponent');
});
