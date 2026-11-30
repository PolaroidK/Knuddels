const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
function engine(browser = {}) {
  const context = { window: browser, Math };
  for (const file of ['hog-dice3d-math.js', 'hog-dice-throw-physics.js']) vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../src/client/app', file), 'utf8'), context);
  return context.window.HogDiceThrowPhysics;
}
test('integriert Schwerkraft, Randkontakte und Ausrollen innerhalb der sichtbaren Fläche', () => {
  const physics = engine().create(340, 180, [42, 42, 42, 42, 42, 42], 19);
  let airborne = false;
  for (let i = 0; i < 480; i++) {
    physics.advance(1 / 120);
    for (const body of physics.bodies) {
      airborne ||= body.z > 0;
      assert.ok(Number.isFinite(body.x)); assert.ok(body.z >= 0);
      assert.ok(body.x >= 0 && body.x <= 340); assert.ok(body.y >= 0 && body.y <= 180);
    }
  }
  assert.ok(airborne); assert.ok(physics.bodies.every(body => body.z === 0 && Math.abs(body.vx) < .1 && Math.abs(body.vy) < .1));
});
test('stößt überlappende Würfel auseinander und kehrt die Kontaktgeschwindigkeit um', () => {
  const physics = engine().create(340, 180, [30, 30], 19), [a, b] = physics.bodies;
  Object.assign(a, { x: 150, y: 90, z: 0, vx: 60, vy: 0, vz: 0 });
  Object.assign(b, { x: 170, y: 90, z: 0, vx: -60, vy: 0, vz: 0 });
  physics.advance(1 / 120);
  assert.ok(b.x - a.x >= a.radius + b.radius - .001); assert.ok(a.vx < 0 && b.vx > 0);
});

test('hält fünf Würfel auch nach gegenseitigem Wegdrücken innerhalb der schmalen Arena', () => {
  const physics = engine().create(374, 82, [35, 35, 35, 35, 35], 71);
  for (let frame = 0; frame < 360; frame++) {
    physics.advance(1 / 120);
    physics.bodies.forEach(body => {
      assert.ok(body.x >= body.radius && body.x <= 374 - body.radius);
      assert.ok(body.y >= Math.min(body.size * 1.25, 41) && body.y <= 82 - body.size * .65);
    });
  }
});

test('passt die laufende Wurffläche bei einem Größenwechsel an', () => {
  const frames = [], api = engine({ requestAnimationFrame: callback => frames.push(callback) });
  const physics = api.create(340, 180, [30, 30], 19), surface = { clientWidth: 340, clientHeight: 180 };
  const models = physics.bodies.map(body => ({ size: body.size, model: { element: { style: {} } } }));
  api.animate(physics, models, () => true, surface); frames.shift()(0);
  surface.clientWidth = 160; surface.clientHeight = 80; frames.shift()(16);
  models.forEach(entry => {
    const style = entry.model.element.style, left = parseFloat(style.left), top = parseFloat(style.top);
    assert.ok(left >= 0 && left + entry.size * 1.18 <= 160);
    assert.ok(top >= 0 && top + entry.size * 1.45 <= 80);
  });
});
