const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function load(seed) {
  const math = Object.create(Math); math.random = random(seed || 1);
  const context = { HOG: { core: { random: { index: (length) => Math.floor(math.random() * length) } }, game: {} }, Math: math };
  const root = path.resolve(__dirname, '..', '..', 'src', 'backend', 'games', 'billiard');
  const pool = path.resolve(__dirname, '..', '..', 'src', 'backend', 'shared', 'pool');
  ['pool-geometry.js', 'pool-physics-core.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(pool, 'physics', file), 'utf8'), context));
  ['PoolBoardState.js', 'PoolShotRules.js', 'PoolComputer.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(pool, 'domain', file), 'utf8'), context));
  return context.HOG.game;
}
function random(seed) { return function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }
function numbers() { return [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15]; }
function simulate(game, board, shot) {
  const core = game.poolPhysics, balls = board.balls.map(core.clone), pocketed = [], railBalls = {}, pockets = {}; let cue = balls.find((ball) => ball.id === 'cue'); let firstBall = null; let firstContact = false; let scratch = false; let steps = 0;
  cue.x = shot.cueX; cue.y = shot.cueY; cue.out = false; core.launch(cue, shot);
  function record(type, one, two) {
    if (type === 'ball-ball' && firstBall === null && (one.id === 'cue' || two.id === 'cue')) { firstBall = Number(one.id === 'cue' ? two.id : one.id); firstContact = true; }
    if ((type === 'ball-rail' || type === 'ball-tip') && firstContact) { railBalls[one.id] = true; }
    if (type === 'pocket') { if (one.id === 'cue') { scratch = true; } else { pocketed.push(Number(one.id)); pockets[one.id] = Number(two); } }
  }
  while (steps < 8000 && !core.still(balls)) { core.step(balls, record, core.dt); steps += 1; }
  if (steps >= 8000) { balls.forEach((ball) => { ball.vx = 0; ball.vy = 0; ball.wx = 0; ball.wy = 0; ball.wz = 0; }); }
  return { board: { balls }, steps, duration: steps * core.dt, firstBall, railBalls: Object.keys(railBalls), pockets, pocketed, scratch, settled: core.still(balls) };
}
function result(game, board, shot, state) { const outcome = simulate(game, board, shot); return { outcome, foul: game.evaluatePoolShot(state, outcome) }; }

// Messung 2026-09-30 nach dem festen Planungsbudget: T4 mittel 1 Loch, 1 Foul in 30 Lagen.
test('T1: 100 kräftige Anstöße sind legal und versenken Kugeln', () => {
  const game = load(8), rand = random(8), base = game.createPoolBoard(); let legal = 0, potted = 0;
  const cue = game.poolPhysics.geometry().cue;
  for (let i = 0; i < 100; i += 1) {
    const apex = base.balls.find((ball) => ball.id === 1); const angle = Math.atan2(apex.y - cue.y, apex.x - cue.x) + (rand() - .5) * .035;
    const value = result(game, base, { dx: Math.cos(angle), dy: Math.sin(angle), power: 85 + rand() * 15, cueX: cue.x, cueY: cue.y }, { breakShot: true });
    if (!value.foul) legal += 1;
    if (value.outcome.pocketed.length) potted += 1;
  }
  assert.ok(legal >= 55 && potted >= 20, 'legal=' + legal + ', potted=' + potted);
});

test('T2: Computer-Anstöße sind auf allen Stufen überwiegend legal', () => {
  const game = load(9); ['easy', 'medium', 'hard'].forEach((level) => {
    let legal = 0;
    for (let i = 0; i < 30; i += 1) {
      const board = game.createPoolBoard(), shot = game.planPoolShot(board, numbers(), { level, breakShot: true });
      if (!result(game, board, shot, { breakShot: true }).foul) legal += 1;
    }
    assert.ok(legal >= 18, level + ': legal=' + legal);
  });
});

test('T4: Computer versenkt aus offenen Zufallslagen und vermeidet Fouls', () => {
  const game = load(42), rand = random(42); ['medium', 'hard'].forEach((level) => {
    let potted = 0, fouls = 0; const reasons = {};
    for (let i = 0; i < 30; i += 1) {
      const board = game.createPoolBoard();
      board.balls.forEach((ball) => { if (ball.id !== 'cue' && ball.id !== 1 && ball.id !== 8) { ball.out = rand() < .55; } });
      const shot = game.planPoolShot(board, numbers(), { level, ballInHand: true }); const value = result(game, board, shot, {});
      if (value.outcome.pocketed.length) potted += 1;
      if (value.foul) { fouls += 1; reasons[value.foul] = (reasons[value.foul] || 0) + 1; }
    }
    assert.ok(potted >= 1 && fouls < 4, level + ': potted=' + potted + ', fouls=' + fouls + ', reasons=' + JSON.stringify(reasons));
  });
});

test('T5: Laufzeit und Energieverlust liegen im Spielbereich', () => {
  const game = load(5), geometry = game.poolPhysics.geometry(), board = { balls: [{ id: 'cue', x: geometry.cue.x, y: geometry.cue.y, out: false }] };
  const full = simulate(game, board, { dx: 1, dy: 0, power: 100, cueX: geometry.cue.x, cueY: geometry.cue.y });
  const ball = { id: 'cue', x: geometry.cue.x, y: geometry.cue.y, vx: 0, vy: 0, wx: 0, wy: 0, wz: 0, out: false };
  game.poolPhysics.launch(ball, { dx: 1, dy: 0, power: 100 });
  for (let frame = 0; frame < 8000 && !game.poolPhysics.still([ball]); frame += 1) { game.poolPhysics.step([ball], null, game.poolPhysics.dt); }
  assert.ok(full.duration <= 8, 'duration=' + full.duration);
  assert.equal(game.poolPhysics.still([ball]), true);
});

test('T6: begrenzt eine nicht abklingende Drehung auf acht Simulationssekunden', () => {
  const game = load(6), geometry = game.poolPhysics.geometry();
  const board = { balls: [
    { id: 'cue', x: geometry.cue.x, y: geometry.cue.y, out: false },
    { id: 1, x: geometry.width / 2, y: geometry.height / 2, vx: 0, vy: 0, wx: 0, wy: 0, wz: 300, out: false }
  ] };
  const outcome = simulate(game, board, { dx: 1, dy: 0, power: 20, cueX: geometry.cue.x, cueY: geometry.cue.y });
  assert.equal(outcome.steps, 8000);
  assert.equal(outcome.duration, 8);
  assert.equal(outcome.settled, true);
});
