// Katapult-Bedienung: Auszug mit Zeiger oder Tastatur erzeugt genau einen Wurf, Fehlgesten nie.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function input() {
  const handlers = {}, windows = {}, captures = new Set(), shots = [];
  let allowed = true;
  const bird = { classList: { add() {}, remove() {} }, focus() {}, addEventListener: (type, fn) => { handlers[type] = fn; },
    setPointerCapture: id => captures.add(id), hasPointerCapture: id => captures.has(id),
    releasePointerCapture: id => { captures.delete(id); handlers.lostpointercapture({ pointerId: id }); } };
  const context = vm.createContext({ document: { getElementById: () => bird }, window: { addEventListener: (type, fn) => { windows[type] = fn; } }, HogKatapultBodies: { sling: { x: 185, y: 385 } } });
  vm.runInContext(fs.readFileSync(path.resolve(__dirname, '../../../src/client/games/knuddelkatapult/app/katapult-input.js'), 'utf8'), context);
  const api = context.window.HogKatapultInput.create({ coordinates: event => ({ x: event.x, y: event.y }) }, () => allowed, (angle, power) => shots.push({ angle, power }));
  return { api, shots, windows, bird, block: () => { allowed = false; api.lock(true); },
    event: (type, values = {}) => handlers[type]({ preventDefault() {}, pointerId: 1, button: 0, ...values }) };
}

test('Ziehen und Loslassen sowie Pfeiltasten mit Leertaste werfen genau einmal aus dem Auszug', () => {
  const pointer = input();
  pointer.event('pointerdown'); pointer.event('pointermove', { x: 105, y: 422 });
  assert.ok(pointer.api.values.angle > 24 && pointer.api.values.angle < 26); assert.equal(pointer.api.values.power, 100);
  pointer.event('pointerup'); pointer.event('pointerup');
  assert.deepEqual(pointer.shots.map(shot => shot.power), [100]); assert.equal(pointer.api.values.power, 0);
  const keys = input(); keys.event('keydown', { key: 'ArrowUp' });
  assert.equal(keys.api.method(), 'keyboard'); assert.equal(keys.api.values.angle, 23);
  keys.event('keydown', { key: 'Escape' }); keys.event('keydown', { key: ' ' }); assert.equal(keys.shots.length, 0);
  keys.event('keydown', { key: 'ArrowLeft' }); keys.event('keydown', { key: ' ' }); keys.event('keydown', { key: ' ', repeat: true });
  assert.equal(keys.shots.length, 1);
});

test('Antippen, zu kurzer oder falscher Auszug, Abbruch, zweiter Finger und Sperre werfen nicht', () => {
  for (const [label, act] of [
    ['Antippen', () => {}],
    ['zu kurz', value => value.event('pointermove', { x: 181, y: 389 })],
    ['nach rechts', value => value.event('pointermove', { x: 220, y: 430 })],
    ...['pointercancel', 'resize', 'blur', 'hog:landscape-change'].map(type => [type, value => { value.event('pointermove', { x: 100, y: 425 }); if (type === 'pointercancel') value.event(type); else value.windows[type](); }]),
    ['zweiter Finger', value => { value.event('pointermove', { pointerId: 2, x: 90, y: 440 }); value.event('pointerup', { pointerId: 2 }); }],
    ['gesperrt', value => { value.event('pointermove', { x: 100, y: 425 }); value.block(); value.event('keydown', { key: ' ' }); }],
  ]) {
    const value = input(); value.event('pointerdown'); act(value); value.event('pointerup');
    assert.equal(value.shots.length, 0, label);
  }
});
