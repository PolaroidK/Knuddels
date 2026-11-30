const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
function fixture(computer = false) {
  const timers = new Map(), published = []; let serial = 0, planning = 0;
  const game = { id: 'test', phase: 'active', pendingShotId: 'shot-1', turn: '2', timeoutEnabled: true };
  const match = { finishShot: () => ({ game, notice: 'Foul – Weiße versenkt.' }), isComputerTurn: () => computer };
  const context = { HOG: { ui: {}, game: { createPoolPlanningQueue: () => ({ enqueue: () => planning++ }) } }, Date,
    setTimeout: (fn, ms) => { timers.set(++serial, { fn, ms }); return serial; }, clearTimeout: id => timers.delete(id) };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../src/backend/shared/pool/ui/HogPoolTurnFlow.js'), 'utf8'), context);
  const flow = context.HOG.ui.createPoolTurnFlow(match, { turnTimers: {}, publish: (state, notice) => published.push({ feedback: state.feedback, deadline: state.turnDeadline, notice }) });
  return { flow, game, timers, published, planning: () => planning, release() { const entry = [...timers.entries()].find(([, job]) => job.ms === 1800); timers.delete(entry[0]); entry[1].fn(); } };
}
test('startet die volle menschliche Zugzeit erst nach der Foulmeldung und plant KI ebenfalls danach', () => {
  for (const computer of [false, true]) {
    const f = fixture(computer); f.flow.finish(f.game, '1', false, {});
    assert.equal(f.published[0].feedback.id, 'shot-1'); assert.equal(f.published[0].deadline, 0);
    assert.equal(f.planning(), 0); assert.equal([...f.timers.values()].some(job => job.ms === 20000), false);
    f.release(); assert.equal(f.game.feedback, null);
    if (computer) { assert.equal(f.planning(), 1); } else { assert.ok(f.game.turnDeadline >= Date.now() + 19900); }
  }
});
test('räumt den Foul-Timer bei Abbruch auf und verhindert einen verspäteten Neustart', () => {
  const f = fixture(); f.flow.finish(f.game, '1', false, {});
  const pending = [...f.timers.values()][0]; f.flow.clearTimers(f.game);
  assert.equal(f.timers.size, 0); pending.fn(); assert.equal(f.published.length, 1);
});
