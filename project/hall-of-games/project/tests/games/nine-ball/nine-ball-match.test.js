const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function createMatch() {
  const context = { HOG: { core: { random: { index: () => 0 } }, game: {} } };
  const pool = path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'shared', 'pool');
  const nineBall = path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'games', 'nine-ball');
  ['pool-geometry.js', 'pool-physics-core.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(pool, 'physics', file), 'utf8'), context, { filename: file }));
  ['PoolBoardState.js', 'PoolComputer.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(pool, 'domain', file), 'utf8'), context, { filename: file }));
  ['NineBallRack.js', 'NineBallGameState.js', 'NineBallSnapshot.js', 'NineBallShotResolver.js', 'NineBallComputerPlanning.js', 'NineBallMatch.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(nineBall, 'domain', file), 'utf8'), context, { filename: file }));
  return context.HOG.game.createNineBallMatch();
}

function board(out) {
  const pocketed = Array.isArray(out) ? out : [out];
  return { balls: ['cue'].concat(Array.from({ length: 9 }, (_, index) => index + 1)).map((id) => ({ id, x: 100, y: 100, out: pocketed.includes(id) })) };
}
const CUE = { cueX: .635, cueY: .57125 };
function online(match) { return match.startOnline([{ id: 1, nick: 'Alex' }, { id: 2, nick: 'Bea' }]).game; }

test('legt ein Diamantrack mit der Eins an der Spitze und der Neun im Zentrum an', () => {
  const game = online(createMatch());
  const byId = Object.fromEntries(game.board.balls.map((ball) => [ball.id, ball]));
  assert.equal(game.board.balls.length, 10);
  assert.ok(byId[1].x < byId[9].x);
  assert.equal(byId[9].y, .57125);
  const rackColumns = Object.values(byId).filter((ball) => ball.id !== 'cue').reduce((columns, ball) => {
    const x = ball.x.toFixed(6); columns[x] = (columns[x] || 0) + 1; return columns;
  }, {});
  assert.deepEqual(Object.keys(rackColumns).sort((a, b) => Number(a) - Number(b)).map((x) => rackColumns[x]), [1, 2, 3, 2, 1]);
});

test('lässt einen regelkonformen Kombinationsstoß auf die Neun gewinnen', () => {
  const match = createMatch(), game = online(match);
  assert.ok(match.startShot(1, Object.assign({ dx: 1, dy: 0, power: 70 }, CUE)).game);
  const result = match.resolveShot(game, 1, { firstBall: 1, pocketed: [9], railBalls: [1], scratch: false, board: board(9) });
  assert.equal(result.game.winner, '1');
  assert.equal(result.game.phase, 'finished');
  assert.match(result.notice, /Neun korrekt/);
});

test('setzt die Neun nach einem Foul wieder auf und gibt freie Platzierung', () => {
  const match = createMatch(), game = online(match);
  match.startShot(1, Object.assign({ dx: 1, dy: 0, power: 70 }, CUE));
  const result = match.resolveShot(game, 1, { firstBall: 2, pocketed: [9], railBalls: [2], scratch: false, board: board(9) });
  assert.equal(result.game.phase, 'active');
  assert.equal(result.game.onTable[9], true);
  assert.equal(result.game.turn, '2');
  assert.equal(result.game.ballInHand, '2');
});

test('fordert nach jedem korrekten Stoß die niedrigste verbleibende Kugel', () => {
  const match = createMatch(), game = online(match);
  match.startShot(1, Object.assign({ dx: 1, dy: 0, power: 70 }, CUE));
  match.resolveShot(game, 1, { firstBall: 1, pocketed: [1], railBalls: [], scratch: false, board: board(1) });
  const state = match.snapshot(game, 1);
  assert.equal(state.lowestBall, 2);
  assert.deepEqual(state.yourBalls, [{ id: 2, onTable: true }]);
  assert.equal(game.turn, '1');
});
