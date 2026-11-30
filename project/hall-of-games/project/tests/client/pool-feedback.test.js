const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
function fixture() {
  let timer, flashes = 0, released = 0, hidden = 0, now = 1000;
  const applied = [], labels = [], scene = { effects: { classList: { add() {}, remove() {} } },
    show: model => { flashes++; labels.push(model); }, hide: () => hidden++ };
  const context = { Date: { now: () => now }, window: { setTimeout: fn => { timer = fn; return 1; }, clearTimeout: () => { timer = null; } } };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../src/client/app/pool/pool-feedback.js'), 'utf8'), context);
  const controller = context.window.HogPoolFeedback.create(scene, { changed() {}, apply: state => applied.push(state), released: () => released++ });
  return { controller, applied, labels, tick: () => { now += 1800; if (timer) timer(); }, flashes: () => flashes, released: () => released, hidden: () => hidden };
}
function foul() { return { turn: 'opponent', notice: 'Foul – Weiße versenkt.', feedback: { id: 'shot-1', message: 'Foul – Weiße versenkt.', milliseconds: 1800 } }; }
test('zeigt ein Foul genau einmal und übernimmt den neuesten Zugzustand erst nach der Meldung', () => {
  const f = fixture(), state = foul();
  assert.equal(f.controller.offer(state), true); assert.equal(f.controller.isActive(), true);
  assert.equal(f.applied.length, 0); assert.equal(f.labels[0].detail, 'Weiße versenkt.');
  f.controller.offer(state); f.controller.offer({ turn: 'opponent', turnDeadline: 23000, notice: '' });
  assert.equal(f.flashes(), 1); f.tick();
  assert.equal(f.controller.isActive(), false); assert.equal(f.applied[0].turnDeadline, 23000);
  assert.equal(f.released(), 1); assert.equal(f.controller.offer(state), false);
});
test('entfernt die bereits gezeigte Foulkopie und stoppt beim Partieende ohne verspäteten Zugwechsel', () => {
  const f = fixture(); f.controller.offer(foul()); f.tick(); assert.equal(f.applied[0].notice, '');
  const ended = fixture(); ended.controller.offer(foul()); ended.controller.stop(); ended.tick();
  assert.equal(ended.controller.isActive(), false); assert.equal(ended.applied.length, 0); assert.equal(ended.released(), 0);
});
test('zieht die während der Meldung verstrichene Speedball-Zeit vom gepufferten Stand ab', () => {
  const f = fixture(); f.controller.offer({ ...foul(), speedballRemaining: 30000 }); f.tick();
  assert.equal(f.applied[0].speedballRemaining, 28200);
});
