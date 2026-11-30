const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFile } = require('node:child_process');

const SHARED = path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'shared', 'pool', 'physics');

function random(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }
function loadClientCore() {
  const context = { window: {}, Math };
  ['pool-geometry.js', 'pool-physics-core.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(SHARED, file), 'utf8'), context, { filename: 'client-' + file }));
  return context.window.HogPoolPhysicsCore;
}
function board(core) {
  const geometry = core.geometry(), spacing = Math.sqrt(3) * geometry.radius + .0001;
  return { balls: [{ id: 'cue', x: geometry.cue.x, y: geometry.cue.y, out: false }].concat(geometry.rack.flatMap((row, rowIndex) => row.map((id, column) => ({ id, x: geometry.foot.x + rowIndex * spacing, y: geometry.foot.y - rowIndex * geometry.radius + column * geometry.radius * 2, out: false })))) };
}
function clientShot(core, start, shot) {
  const balls = start.balls.map(core.clone), pocketed = [], rails = {}, pockets = {}; let cue = balls.find((ball) => ball.id === 'cue'); let firstBall = null; let firstContact = false; let scratch = false; let steps = 0;
  cue.x = shot.cueX; cue.y = shot.cueY; cue.out = false; core.launch(cue, shot);
  function record(type, one, two) {
    if (type === 'ball-ball' && firstBall === null && (one.id === 'cue' || two.id === 'cue')) { firstBall = Number(one.id === 'cue' ? two.id : one.id); firstContact = true; }
    if ((type === 'ball-rail' || type === 'ball-tip') && firstContact) { rails[one.id] = true; }
    if (type === 'pocket') { if (one.id === 'cue') { scratch = true; } else { pocketed.push(Number(one.id)); pockets[one.id] = Number(two); } }
  }
  while (steps < 8000 && !core.still(balls)) { core.step(balls, record, core.dt); steps += 1; }
  if (steps >= 8000) { balls.forEach((ball) => { ball.vx = 0; ball.vy = 0; ball.wx = 0; ball.wy = 0; ball.wz = 0; }); }
  return { board: { balls: balls.map((ball) => ({ id: ball.id, x: ball.x, y: ball.y, out: !!ball.out })) }, firstBall, railBalls: Object.keys(rails), pockets, pocketed, scratch };
}
function randomShot(start, core, rand) {
  const cue = start.balls.find((ball) => ball.id === 'cue'), angle = rand() * Math.PI * 2;
  return { dx: Math.cos(angle), dy: Math.sin(angle), power: 35 + rand() * 65, cueX: cue.x, cueY: cue.y };
}
function compare(first, second, start, shot, label) { assert.deepEqual(clientShot(first, start, shot), clientShot(second, start, shot), label); }
function runShard(shard, shardCount) {
  const first = loadClientCore(), second = loadClientCore(), rand = random(719), geometry = first.geometry();
  for (let index = 0; index < shard * 23; index += 1) { rand(); }
  for (let index = shard; index < 500; index += shardCount) {
    const start = board(first), apex = start.balls[1], angle = Math.atan2(apex.y - geometry.cue.y, apex.x - geometry.cue.x) + (rand() - .5) * .06;
    compare(first, second, start, { dx: Math.cos(angle), dy: Math.sin(angle), power: 70 + rand() * 30, cueX: geometry.cue.x, cueY: geometry.cue.y }, 'break ' + index);
  }
  for (let index = shard; index < 120; index += shardCount) {
    const start = board(first); start.balls.forEach((ball) => { if (ball.id !== 'cue' && ball.id !== 8) { ball.out = rand() < .42; } });
    compare(first, second, start, randomShot(start, first, rand), 'open table ' + index);
  }
}
function worker(shard) {
  const env = Object.assign({}, process.env, { HOG_POOL_PARITY_SHARD: String(shard) }); delete env.NODE_TEST_CONTEXT;
  return new Promise((resolve, reject) => execFile(process.execPath, ['--test', __filename], { env, maxBuffer: 1024 * 1024 }, (error, stdout, stderr) => error ? reject(new Error(stdout + stderr)) : resolve()));
}
if (process.env.HOG_POOL_PARITY_SHARD !== undefined) {
  test('Client-Physik-Parität: Teilmenge ' + process.env.HOG_POOL_PARITY_SHARD, () => runShard(Number(process.env.HOG_POOL_PARITY_SHARD), 8));
} else {
  test('zwei Clients berechnen 500 zufällige Anstöße und offene Lagen identisch', async () => { await Promise.all(Array.from({ length: 8 }, (_, shard) => worker(shard))); });
}
