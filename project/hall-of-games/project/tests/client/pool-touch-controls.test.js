const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createElement } = require('../support/client-dom');

function fixture() {
  const root = createElement('div'), button = createElement('button'), frames = [], powers = [], cancelled = [];
  let shots = 0, aims = 0;
  root.setPointerCapture = () => {};
  const context = { performance: { now: () => 1000 }, requestAnimationFrame(fn) { frames.push(fn); return frames.length; }, cancelAnimationFrame(id) { cancelled.push(id); } };
  context.window = context;
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../src/client/app/pool/pool-table-controls.js'), 'utf8'), context);
  const controls = context.HogPoolTableControls.create(root, { touchButton: button, canCharge: () => true, canAim: () => true,
    setPower: value => powers.push(value), shoot() { shots++; }, point: () => ({ x: 1, y: 2 }), aim() { aims++; } });
  return { root, button, controls, powers, cancelled, tick() { frames.shift()(1700); },
    event(pointerId = 1) { return { pointerId, currentTarget: button, preventDefault() {} }; }, shots: () => shots, aims: () => aims };
}

test('bricht eine beim Ansichtswechsel zurückgesetzte Kraftladung ab, ohne später versehentlich zu stoßen', () => {
  const f = fixture();
  f.button.dispatch('pointerdown', f.event()); f.tick();
  assert.equal(f.powers.at(-1), 50);
  f.controls.reset();
  assert.equal(f.powers.at(-1), 0);
  assert.ok(f.cancelled.length > 0);
  f.button.dispatch('pointerup', f.event());
  assert.equal(f.shots(), 0);
  f.button.dispatch('pointerdown', f.event(2));
  f.button.dispatch('pointerup', f.event(2));
  f.button.dispatch('pointerup', f.event(2));
  assert.equal(f.shots(), 1);
});

test('erhält Links-Zielen und Rechts-Laden nach der Layoutänderung', () => {
  const f = fixture();
  f.root.dispatch('pointerdown', { pointerType: 'mouse', button: 0 });
  assert.equal(f.aims(), 1); assert.equal(f.shots(), 0);
  f.root.dispatch('pointerdown', { pointerType: 'mouse', button: 2, pointerId: 3, preventDefault() {} });
  f.root.dispatch('pointerup', { pointerId: 3 });
  assert.equal(f.shots(), 1);
});
