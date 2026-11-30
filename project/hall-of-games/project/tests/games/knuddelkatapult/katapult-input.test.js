const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../../../..');
function input() {
  const handlers = {}, windows = {}, captures = new Set(), shots = [];
  let allowed = true;
  const bird = { classList: { add() {}, remove() {} }, focus() {},
    addEventListener: (type, fn) => { handlers[type] = fn; },
    setPointerCapture: id => captures.add(id), hasPointerCapture: id => captures.has(id),
    releasePointerCapture: id => { captures.delete(id); handlers.lostpointercapture({ pointerId: id }); }
  };
  const context = vm.createContext({ document: { getElementById: () => bird },
    window: { addEventListener: (type, fn) => { windows[type] = fn; } },
    HogKatapultBodies: { sling: { x: 185, y: 385 } } });
  vm.runInContext(fs.readFileSync(path.join(root, 'project/src/client/games/knuddelkatapult/app/katapult-input.js'), 'utf8'), context);
  const api = context.window.HogKatapultInput.create({ coordinates: event => ({ x: event.x, y: event.y }) }, () => allowed, (angle, power) => shots.push({ angle, power }));
  return { api, shots, windows, bird, setAllowed: value => { allowed = value; },
    event: (type, values = {}) => handlers[type]({ preventDefault() {}, pointerId: 1, button: 0, ...values }) };
}
test('Ziehen und Loslassen erzeugt genau einen Wurf aus dem Auszug', () => {
  const value = input();
  value.event('pointerdown'); value.event('pointermove', { x: 105, y: 422 });
  assert.ok(value.api.values.angle > 24 && value.api.values.angle < 26);
  assert.equal(value.api.values.power, 100);
  value.event('pointerup'); value.event('pointerup');
  assert.equal(value.shots.length, 1);
  assert.equal(value.shots[0].power, 100, 'Capture-Verlust beim Loslassen darf den vorbereiteten Wurf nicht löschen');
  assert.equal(value.api.values.power, 0);
});
test('Antippen, zu kurzer Auszug und Ziehen nach rechts verbrauchen keinen Wurf', () => {
  for (const point of [null, { x: 181, y: 389 }, { x: 220, y: 430 }]) {
    const value = input(); value.event('pointerdown');
    if (point) { value.event('pointermove', point); }
    value.event('pointerup'); assert.equal(value.shots.length, 0);
  }
});
test('Abgebrochene Geste und Größenwechsel werfen nicht versehentlich', () => {
  for (const cancel of ['pointercancel', 'resize', 'blur', 'hog:landscape-change']) {
    const value = input(); value.event('pointerdown'); value.event('pointermove', { x: 100, y: 425 });
    if (cancel === 'pointercancel') { value.event(cancel); } else { value.windows[cancel](); }
    value.event('pointerup'); assert.equal(value.shots.length, 0); assert.equal(value.api.values.power, 0);
  }
});
test('Ein zweiter Finger übernimmt keine laufende Geste; gesperrte Zustände werfen nicht', () => {
  const value = input(); value.event('pointerdown');
  value.event('pointermove', { pointerId: 2, x: 90, y: 440 });
  value.event('pointerup', { pointerId: 2 }); assert.equal(value.shots.length, 0);
  value.event('pointermove', { x: 100, y: 425 }); value.setAllowed(false); value.api.lock(true);
  value.event('pointerup'); value.event('keydown', { key: ' ' }); assert.equal(value.shots.length, 0);
  assert.equal(value.bird.disabled, true);
});
test('Tastatur bedient denselben Auszug, Escape bricht ab und Leertaste wirft einmal', () => {
  const value = input(); value.event('keydown', { key: 'ArrowUp' });
  assert.equal(value.api.method(), 'keyboard'); assert.equal(value.api.values.angle, 23);
  value.event('keydown', { key: 'Escape' }); value.event('keydown', { key: ' ' });
  assert.equal(value.shots.length, 0);
  value.event('keydown', { key: 'ArrowLeft' }); value.event('keydown', { key: ' ' });
  value.event('keydown', { key: ' ', repeat: true }); assert.equal(value.shots.length, 1);
});
function physics() {
  const context = vm.createContext({ HOG: { game: {} } });
  for (const name of ['Bodies', 'Contacts', 'Solver', 'Trajectory']) {
    vm.runInContext(fs.readFileSync(path.join(root, 'project/src/backend/games/knuddelkatapult/domain/Katapult' + name + '.js'), 'utf8'), context);
  }
  return context.HOG.game;
}
test('Punkte liegen exakt auf dem ungestörten Flug des echten Physikkerns', () => {
  const api = physics(), B = api.HogKatapultBodies, radians = 35 * Math.PI / 180;
  const points = api.HogKatapultTrajectory.trace(35, 100, []);
  const ball = B.create({ id: 'shot', material: 'bird', radius: 21, x: B.sling.x, y: B.sling.y, vx: Math.cos(radians) * 850, vy: -Math.sin(radians) * 850 });
  const world = { time: 0, bodies: [ball] };
  assert.ok(points.length > 15);
  for (const point of points) {
    for (let tick = 0; tick < 8; tick++) { api.HogKatapultSolver.step(world); }
    assert.ok(Math.abs(point.x - ball.x) < 1e-9); assert.ok(Math.abs(point.y - ball.y) < 1e-9);
  }
});
test('Vorschau endet am ersten Hindernis und verändert keine Spielkörper', () => {
  const api = physics(), B = api.HogKatapultBodies;
  const wall = B.create({ id: 'wall', material: 'stone', x: 440, y: 300, width: 20, height: 600, fixed: true });
  const before = JSON.stringify(wall), blocked = api.HogKatapultTrajectory.trace(22, 100, [wall]);
  assert.ok(blocked.length > 1); assert.ok(blocked.at(-1).x < 416);
  assert.equal(JSON.stringify(wall), before);
  wall.removed = true;
  assert.ok(api.HogKatapultTrajectory.trace(22, 100, [wall]).at(-1).x > 416);
  assert.equal(api.HogKatapultTrajectory.trace(22, 0, []).length, 0);
});
