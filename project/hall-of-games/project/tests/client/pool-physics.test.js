const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function physics() {
  const context = { window: {} };
  const shared = path.resolve(__dirname, '..', '..', 'src', 'backend', 'shared', 'pool', 'physics');
  ['pool-geometry.js', 'pool-physics-core.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(shared, file), 'utf8'), context, { filename: file }));
  return context.window.HogPoolPhysicsCore;
}

function ball(x, y, vx, vy) { return { x, y, vx, vy, wx: 0, wy: 0, wz: 0, out: false }; }
function step(core, balls, callback) { core.step(balls, callback, core.dt); }

test('überträgt den Impuls beim zentralen Kugelkontakt', () => {
  const core = physics(), cue = ball(.50, .55, 2, 0), object = ball(.55, .55, 0, 0);
  step(core, [cue, object]);
  assert.ok(object.vx > cue.vx);
  assert.ok(object.vx > 1);
});

test('richtet Banden und Taschen an der Tischgrafik aus', () => {
  const geo = physics().geometry(), scale = geo.image.scale, felt = geo.image.felt, lowerLeft = geo.pockets[0];
  assert.deepEqual(felt, [91, 95, 1107, 552]);
  assert.ok(Math.abs(felt[0] + lowerLeft[0] / scale - 83) < .01);
  assert.ok(Math.abs(felt[3] - lowerLeft[1] / scale - 560) < .01);
});

test('trennt Kugeln mit identischem Mittelpunkt zuverlässig', () => {
  const core = physics(), geo = core.geometry(), first = ball(.8, .55, 0, 0), second = ball(.8, .55, 0, 0);
  first.id = 1; second.id = 2;
  step(core, [first, second]);
  assert.ok(Math.hypot(second.x - first.x, second.y - first.y) >= geo.radius * 2 - .000001);
});

test('trennt auch einen kompakten Kugelstapel ohne sichtbare Überlappung', () => {
  const core = physics(), geo = core.geometry(), balls = [1, 2, 3, 4, 5].map((id) => Object.assign(ball(.8, .55, 0, 0), { id }));
  step(core, balls);
  balls.forEach((first, index) => balls.slice(index + 1).forEach((second) => {
    assert.ok(Math.hypot(second.x - first.x, second.y - first.y) >= geo.radius * 2 - .00001);
  }));
});

test('lässt die Ecktaschenöffnung zwischen ihren Spitzen frei', () => {
  const geo = physics().geometry(), corner = Math.hypot(geo.tips[1][0] - geo.tips[0][0], geo.tips[1][1] - geo.tips[0][1]), side = Math.hypot(geo.tips[3][0] - geo.tips[2][0], geo.tips[3][1] - geo.tips[2][1]);
  assert.ok(corner >= geo.cornerMouth);
  assert.ok(corner > (geo.radius + geo.tipRadius) * 3.5);
  assert.ok(side + .000001 >= geo.sideMouth);
  assert.ok(geo.pockets[1][2] > geo.pockets[0][2]);
  assert.ok(geo.pockets[4][2] > geo.pockets[3][2]);
});

test('lässt die Weiße nicht auf einer anderen Kugel platzieren', () => {
  const core = physics(), geo = core.geometry(), object = ball(.8, .55, 0, 0);
  object.id = 8;
  assert.equal(core.legalPlacement([ball(.4, .55, 0, 0), object], object.x, object.y), false);
  assert.equal(core.legalPlacement([ball(.4, .55, 0, 0), object], object.x + geo.radius * 2 + .002, object.y), true);
});

test('reflektiert Kugeln an den sichtbaren Banden mit Energieverlust', () => {
  const core = physics(), geo = core.geometry(), moving = ball(.033, geo.height / 2, -4, 0);
  step(core, [moving]);
  assert.ok(moving.vx > 0);
  assert.ok(moving.vx < 4);
  assert.ok(moving.x >= 0);
});

test('versenkt eine Kugel in einer Taschenöffnung', () => {
  const core = physics(), geo = core.geometry(), moving = ball(geo.width / 2, .01, 0, -4); let sunk = false;
  step(core, [moving], (type) => { sunk = type === 'pocket'; });
  assert.equal(sunk, true);
  assert.equal(moving.out, true);
});

test('versenkt direkte Stöße in jede sichtbare Tasche', () => {
  const core = physics(), geo = core.geometry();
  geo.pockets.forEach((pocket, index) => {
    const dx = pocket[0] - geo.width / 2, dy = pocket[1] - geo.height / 2, length = Math.hypot(dx, dy);
    const moving = ball(geo.width / 2, geo.height / 2, dx / length * 5, dy / length * 5); let sunk = false;
    for (let frame = 0; frame < 5000 && !moving.out; frame += 1) { step(core, [moving], (type) => { sunk = type === 'pocket'; }); }
    assert.equal(sunk, true, 'Tasche ' + index);
    assert.equal(moving.out, true, 'Tasche ' + index);
  });
});

test('verschluckt keine Kugel außerhalb der sichtbaren Taschenöffnung', () => {
  const core = physics(), geo = core.geometry(), pocket = geo.pockets[1], capture = pocket[2];
  const moving = ball(pocket[0] + capture + .003, pocket[1], -.1, 0); let sunk = false;
  step(core, [moving], (type) => { sunk = type === 'pocket'; });
  assert.equal(sunk, false);
  assert.equal(moving.out, false);
});

test('lässt einen Fehlschuss an der Taschenbacke auf dem Tisch', () => {
  const core = physics(), geo = core.geometry(), moving = ball(geo.width / 2 + .11, .04, 0, -2); let sunk = false;
  step(core, [moving], (type) => { sunk = type === 'pocket'; });
  assert.equal(sunk, false);
  assert.equal(moving.out, false);
});

test('begrenzt hohes Tempo und hält Kugeln innerhalb der Tischgeometrie', () => {
  const core = physics(), geo = core.geometry(), moving = ball(geo.width - .04, geo.height - .04, 30, 20);
  for (let frame = 0; frame < 200 && !moving.out; frame += 1) {
    step(core, [moving]);
    assert.ok(moving.x >= -geo.radius && moving.x <= geo.width + geo.radius);
    assert.ok(moving.y >= -geo.radius && moving.y <= geo.height + geo.radius);
  }
});

test('hält einen vollständigen Anstoß in jedem Simulationsschritt überlappungsfrei', () => {
  const core = physics(), geo = core.geometry(), spacing = Math.sqrt(3) * geo.radius + .0001;
  const balls = [Object.assign(ball(geo.cue.x, geo.cue.y, 0, 0), { id: 'cue' })];
  geo.rack.forEach((row, rowIndex) => row.forEach((id, column) => balls.push(Object.assign(ball(geo.foot.x + rowIndex * spacing, geo.foot.y - rowIndex * geo.radius + column * geo.radius * 2, 0, 0), { id }))));
  core.launch(balls[0], { dx: 1, dy: 0, power: 100 });
  for (let frame = 0; frame < 8000 && !core.still(balls); frame += 1) {
    step(core, balls);
    balls.forEach((first, index) => balls.slice(index + 1).forEach((second) => {
      if (!first.out && !second.out) { assert.ok(Math.hypot(second.x - first.x, second.y - first.y) >= geo.radius * 2 - .00001); }
    }));
  }
});
