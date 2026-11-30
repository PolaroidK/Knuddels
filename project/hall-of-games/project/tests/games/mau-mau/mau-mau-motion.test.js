const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('schnelle Folgezustände ersetzen keine laufende Kartenreaktion', () => {
  const rendered = [], timers = [], marks = [];
  const image = { classList: { add: value => marks.push(value) } };
  const context = { window: {}, document: { querySelectorAll: () => [], querySelector: () => image, getElementById: () => image }, setTimeout: (run, delay) => timers.push({ run, delay }) };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../../src/client/games/mau-mau/app/mau-mau-motion.js'), 'utf8'), context);
  const receive = context.window.HogMauMauMotion.connect(state => rendered.push(state.top.id));
  const state = id => ({ id: 'match', top: { id }, turn: 'you', player: { hand: [] }, players: [], currentSuit: 'H' });
  receive(state('H-9')); receive(state('H-8')); receive(state('H-7'));
  assert.deepEqual(rendered, ['H-9']); timers.shift().run();
  assert.deepEqual(rendered, ['H-9', 'H-8']); assert.equal(timers[0].delay, 560);
  timers.shift().run(); assert.deepEqual(rendered, ['H-9', 'H-8', 'H-7']);
  assert.deepEqual(marks, ['from-own', 'from-own']);
});
