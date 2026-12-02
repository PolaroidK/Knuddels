const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createClock } = require('./clock.cjs');

test('steuerbare Uhr führt fällige Timer in zeitlicher Reihenfolge zu ihrer Fälligkeit aus', () => {
  const clock = createClock({ now: 1000 }), calls = [];
  clock.setTimeout(() => calls.push(['spät', clock.now()]), 300);
  clock.setTimeout(() => calls.push(['früh', clock.now(), new clock.Date().getTime()]), 100);
  const cancelled = clock.setTimeout(() => calls.push(['abgebrochen']), 50);
  clock.clearTimeout(cancelled);
  assert.equal(clock.advance(200), 1200);
  assert.deepEqual(calls, [['früh', 1100, 1100]]);
  clock.advance(100);
  assert.deepEqual(calls.at(-1), ['spät', 1300]);
  assert.equal(clock.Date.now(), 1300);
  assert.equal(clock.pending(), 0);
});

test('Intervalle laufen ohne echte Wartezeit wiederholt, endlose Timerketten werden erkannt', () => {
  const clock = createClock({ now: 0, maxSteps: 50 });
  let ticks = 0;
  const id = clock.setInterval(() => { ticks++; }, 1000);
  clock.advance(3500);
  assert.equal(ticks, 3);
  clock.clearInterval(id);
  const endless = () => clock.setTimeout(endless, 0);
  endless();
  assert.throws(() => clock.advance(1), /Mehr als 50 Timeraufrufe/);
  assert.throws(() => clock.advance(-1), /nicht negative/);
});
