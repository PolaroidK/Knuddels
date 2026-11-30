const test = require('node:test');
const assert = require('node:assert/strict');
const { arenaFixture } = require('../support/dice-arena');

function setup(width = 350, height = 240, count = 2, seed = 19, extra = {}) {
  const f = arenaFixture(), random = f.window.HogDice3DMath.mulberry32(seed);
  const specs = Array.from({ length: count }, (_, i) => ({ value: i % 6 + 1, colour: 'red' }));
  return { f, motion: f.window.HogDiceArenaMotion.create(width, height, specs, { random, ...extra }) };
}
function assertCorners(f, body, width, height) {
  const c = Math.cos(40 * Math.PI / 180), s = Math.sin(40 * Math.PI / 180), perspective = body.size * 9;
  for (const x of [-.5, .5]) for (const y of [-.5, .5]) for (const z of [-.5, .5]) {
    const v = f.window.HogDice3DMath.apply(body.rotation, [x * body.size, y * body.size, z * body.size]);
    const screenY = c * (v[1] - body.z) + s * v[2], depth = -s * (v[1] - body.z) + c * v[2];
    const scale = perspective / (perspective - depth), px = body.x + v[0] * scale, py = body.y + screenY * scale;
    assert.ok(px >= -.001 && px <= width + .001 && py >= -.001 && py <= height + .001, `Ecke ${px},${py} außerhalb ${width}×${height}`);
  }
}

test('hält gedrehte Würfelecken bei mehreren Körpern und schmalen Arenen im sichtbaren Rechteck', () => {
  for (const [width, height] of [[800, 600], [320, 180], [120, 70], [70, 160], [35, 25]]) {
    for (const count of [1, 2, 6, 8]) {
      const { f, motion } = setup(width, height, count);
      for (let i = 0; i < 300; i++) {
        motion.advance(1 / 120); motion.bodies.forEach(body => assertCorners(f, body, width, height));
      }
      assert.ok(motion.resting(), `${count} Würfel kommen in ${width}×${height} zur Ruhe`);
      for (const a of motion.bodies) for (const b of motion.bodies) if (a !== b) {
        assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= a.radius + b.radius - .05, 'keine überlappende Endlage');
      }
    }
  }
});

test('berechnet Boden-, Wand- und Würfelimpulse aus tatsächlichen Kontakten', () => {
  const hits = [], { motion } = setup(340, 230, 2, 19, { onContact(index, kind, strength) { hits.push({ index, kind, strength }); } });
  const [a, b] = motion.bodies;
  Object.assign(a, { x: 140, y: 120, z: 0, vx: 120, vy: 0, vz: 0 });
  Object.assign(b, { x: 190, y: 120, z: 0, vx: -120, vy: 0, vz: 0 });
  motion.advance(1 / 120);
  assert.ok(a.vx < 0 && b.vx > 0); assert.ok(hits.some(hit => hit.kind === 'die'));
  a.x = a.radius; a.vx = -180; motion.advance(1 / 120);
  assert.ok(a.vx > 0); assert.ok(hits.some(hit => hit.kind === 'wall'));
  a.z = .1; a.vz = -120; motion.advance(1 / 120);
  assert.ok(a.vz > 0); assert.ok(hits.some(hit => hit.kind === 'floor'));
});

test('bewahrt unabhängig von Zufallsbewegung alle Serverwerte und Farben in der ruhenden 3D-Oberseite', () => {
  const colours = ['red', 'blue', 'green', 'yellow', 'orange', 'pink', 'purple', 'turquoise'];
  const f = arenaFixture();
  for (const colour of colours) for (let value = 1; value <= 6; value++) {
    const motion = f.window.HogDiceArenaMotion.create(300, 200, [{ value, colour }], { random: f.window.HogDice3DMath.mulberry32(value * 73) });
    for (let i = 0; i < 400; i++) motion.advance(1 / 120);
    const body = motion.bodies[0], model = f.window.HogDice3D.create(f.board, { color: colour, size: body.size });
    model.setPose(body.rotation, body.z);
    assert.ok(motion.resting()); assert.equal(model.getTopFace(), value); assert.equal(body.colour, colour);
    assert.equal(body.z, 0); assert.equal(Math.hypot(body.vx, body.vy, body.vz, ...body.angular), 0);
    const previous = JSON.stringify(body); motion.advance(.1); assert.equal(JSON.stringify(body), previous);
    model.destroy(); assert.equal(f.board.children.length, 0);
  }
});

test('führt bei starkem Resize den Körper und seine Ecken in die neue sichtbare Geometrie über', () => {
  const { f, motion } = setup(800, 600, 6);
  for (let i = 0; i < 24; i++) motion.advance(1 / 120);
  motion.resize(100, 65);
  for (let i = 0; i < 400; i++) { motion.advance(1 / 120); motion.bodies.forEach(body => assertCorners(f, body, 100, 65)); }
  assert.ok(motion.resting());
});

test('reagiert auf gleiche Zeit und Zufallsquelle reproduzierbar', () => {
  const a = setup().motion, b = setup().motion;
  for (let i = 0; i < 60; i++) { a.advance(1 / 120); }
  for (let i = 0; i < 10; i++) { b.advance(1 / 20); }
  for (let i = 0; i < a.bodies.length; i++) for (const axis of ['x', 'y', 'z', 'vx', 'vy', 'vz']) {
    assert.ok(Math.abs(a.bodies[i][axis] - b.bodies[i][axis]) < .00001, 'gleiche integrierte Zeit unabhängig von Bildrate');
  }
});

test('kommt auch nach wechselnden Kontaktfolgen verschiedener Startimpulse zuverlässig zur Ruhe', () => {
  for (let seed = 1; seed <= 32; seed++) {
    const { f, motion } = setup(180, 100, 6, seed);
    for (let i = 0; i < 360; i++) { motion.advance(1 / 120); motion.bodies.forEach(body => assertCorners(f, body, 180, 100)); }
    assert.ok(motion.resting(), `Startimpuls ${seed} beendet den Wurf`);
    for (const a of motion.bodies) for (const b of motion.bodies) if (a !== b) {
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= a.radius + b.radius - .05, `Endkontakt ${seed}`);
    }
  }
});
