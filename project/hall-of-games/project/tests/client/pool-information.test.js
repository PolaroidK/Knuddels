const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parsePage } = require('../support/client-dom');
const root = path.resolve(__dirname, '../../src/client');
function fixture(variant) {
  const document = parsePage(fs.readFileSync(path.join(root, 'games', variant, 'index.html'), 'utf8'));
  let now = 1000, frame; const timers = [];
  const context = { document, Date: { now: () => now }, requestAnimationFrame(fn) { frame = fn; return 1; }, setTimeout(fn) { timers.push(fn); }, clearTimeout() {},
    HogPoolBallRenderer: { source: id => String(id) }, HogPoolGroupLabels: { name: id => id } };
  context.window = context;
  vm.runInNewContext(fs.readFileSync(path.join(root, 'app/pool/game-hud.js'), 'utf8'), context);
  return { document, update: context.HogGameHud.update, toast: context.HogGameHud.showToast, expireNotice() { timers.at(-1)(); }, tick(ms) { now += ms; if (frame) frame(); }, text: id => document.getElementById(id).textContent };
}
function state(variant, extra = {}) {
  return { variant, phase: 'active', turn: 'you', revision: 1, remaining: { voll: 7, halb: 7, nine: 9, snooker: 15 }, ...extra };
}
test('hält Zielkugel, Zug und Sekunden außerhalb der drehbaren Tischfläche', () => {
  const f = fixture('nine-ball');
  f.update(state('nine-ball', { lowestBall: 4, yourGroup: 'nine', opponentGroup: 'nine', turnRemaining: 19000 }));
  assert.match(f.text('pool-target'), /Zielkugel: 4/);
  assert.equal(f.text('pool-turn'), 'Dein Zug'); assert.equal(f.text('pool-time'), '19 s');
  assert.equal(f.document.querySelector('.table-area').querySelector('.table-hud'), null);
  assert.equal(f.document.getElementById('your-balls').parentNode.className, 'pool-objective');
  assert.equal(f.document.getElementById('opponent-balls').parentNode.className, 'pool-objective');
  f.tick(2000); assert.equal(f.text('pool-time'), '17 s');
});
test('zeigt im Snooker das reale Ziel und die Punkte beider Personen', () => {
  const f = fixture('snooker'); f.update(state('snooker', { targetLabel: 'Rot' }));
  assert.equal(f.text('pool-target'), 'Ziel: Rot');
  assert.ok(f.document.getElementById('your-score')); assert.ok(f.document.getElementById('opponent-score'));
  assert.equal(f.document.getElementById('opponent-balls'), null);
});

test('zeigt die Gruppenzuweisung nur kurz, lässt Fouls aber als konkrete Rückmeldung stehen', () => {
  const f = fixture('billiard'), notice = f.document.getElementById('match-status');
  f.update(state('eight'));
  notice.textContent = 'Anna: Halbe · Ben: Volle.'; f.toast();
  assert.equal(f.document.getElementById('pool-turn').hidden, true);
  f.expireNotice();
  assert.equal(notice.textContent, '');
  assert.equal(f.document.getElementById('pool-turn').hidden, false);
  notice.textContent = 'Foul: Weiße versenkt.'; f.toast(); f.expireNotice();
  assert.equal(notice.textContent, 'Foul: Weiße versenkt.');
  assert.equal(f.document.getElementById('pool-turn').hidden, true);
});

test('gibt einem konkreten Ereignis Vorrang vor doppelter Zug- und Handlungshilfe', () => {
  const f = fixture('billiard'); f.update(state('billiard'));
  f.document.getElementById('match-status').textContent = 'Foul – Weiße platzieren'; f.toast();
  assert.equal(f.document.getElementById('pool-turn').hidden, true);
  assert.equal(f.document.getElementById('shot-help').hidden, true);
  f.document.getElementById('match-status').textContent = ''; f.toast();
  assert.equal(f.document.getElementById('pool-turn').hidden, false);
  assert.equal(f.document.getElementById('shot-help').hidden, false);
});
test('führt die Speedball-Zeit über Minutengrenzen und friert den Endwert ein', () => {
  const f = fixture('speedball');
  f.update(state('speedball', { speedballRemaining: 121000, speedballLimit: 180000 }));
  assert.equal(f.text('opponent-name'), '2:01');
  f.tick(2000); assert.equal(f.text('opponent-name'), '1:59');
  f.update(state('speedball', { speedballRemaining: 121000, speedballLimit: 180000, rolling: true }));
  assert.equal(f.text('opponent-name'), '1:59', 'Ein Stoß darf die Uhr nicht auf den alten Snapshotwert zurücksetzen');
  f.update(state('speedball', { revision: 2, speedballRemaining: 114000, speedballLimit: 180000 }));
  f.tick(0); assert.equal(f.text('opponent-name'), '1:54');
  f.update(state('speedball', { phase: 'finished', revision: 2, speedballRemaining: 0 }));
  f.tick(1000); assert.equal(f.text('opponent-name'), '0:00');
  assert.equal(f.document.getElementById('pool-turn').hidden, true);
});
