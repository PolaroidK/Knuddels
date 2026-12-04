'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createWishQueue } = require('../../src/wish-queue');
const { createStudioWishActions } = require('../../src/studio-wish-actions');
const tick = () => new Promise(resolve => setImmediate(resolve));

// Synthetische Wunschbelege mit virtueller Zeit; keine native Laufzeitmessung. Den HTTP-Weg
// studioWishAction prüft tests/funktionen/wunschregie/wunschaktionen.test.js.
async function fixture() {
  const epoch = 1_800_000_000_000, timers = new Map(), events = [], submits = [], reads = [];
  const wish = { submissionId: 'knuddels:timing', state: 'queued', position: 1,
    sourceUpdatedAt: epoch, text: 'Synthetischer Prüftitel' };
  const queue = createWishQueue();
  let time = 0, timerId = 0, receipt = null, available = true, failure = false, blocked = null;
  let activeReads = 0, maxActiveReads = 0, writes = 0, refreshes = 0;
  // Synthetischer Wunschweg mit derselben Schnittstelle wie window.mischwerk (cloud:studio-wish-*).
  const api = {
    async submitStudioWishAction(input) {
      assert.equal(input.operation, 'submit'); assert.equal(input.contractVersion, 2);
      submits.push(input);
      receipt = { requestId: input.requestId, submissionId: input.submissionId,
        action: input.action, state: 'pending', reason: null };
      return { ...receipt };
    },
    async loadStudioWishActions(requestIds) {
      reads.push(time); activeReads++; maxActiveReads = Math.max(maxActiveReads, activeReads);
      try {
        if (blocked) await blocked;
        if (failure) throw Error('Die Verbindung wurde unterbrochen.');
        return { available, serverTime: epoch + time,
          commands: requestIds.length && receipt ? [{ ...receipt }] : [] };
      } finally { activeReads--; }
    },
  };
  const controller = createStudioWishActions({ api, queue,
    persist: async () => { writes++; return true; },
    refreshWishes: async () => { refreshes++; return true; }, getWishes: () => [wish], getTrack: id => ({ id }),
    onChange: state => events.push(state), onQueueChange() {},
    schedule: (callback, delay) => { timers.set(++timerId, { callback, at: time + delay }); return timerId; },
    cancel: id => timers.delete(id) });
  controller.setIdentity('timing-dj'); await tick();
  return { controller, queue, submits, reads, events,
    async advance(end) {
      assert.ok(end >= time);
      for (;;) {
        const next = [...timers].sort((a, b) => a[1].at - b[1].at)[0];
        if (!next || next[1].at > end) break;
        time = next[1].at; timers.delete(next[0]); next[1].callback(); await tick();
      }
      time = end; await tick();
    },
    begin: () => controller.begin(wish.submissionId, 'accept', 'synthetic-track'),
    receipt: changes => { receipt = { ...receipt, ...changes }; },
    setAvailable: value => { available = value; }, setFailure: value => { failure = value; },
    block() { blocked = new Promise(resolve => { this.unblock = () => { blocked = null; resolve(); }; }); },
    get maxActiveReads() { return maxActiveReads; }, get writes() { return writes; }, get refreshes() { return refreshes; },
  };
}

for (const [period, issuedAt] of [[5000, 4999], [5000, 5001], [20000, 19999], [20000, 20001]]) {
  test(`Studio verarbeitet Quittung bei ${period / 1000}-Sekunden-Takt nach Auftrag bei ${issuedAt} ms`, async () => {
    const f = await fixture(); await f.advance(issuedAt); await f.begin();
    const deliveredAt = (Math.floor(issuedAt / period) + 1) * period;
    const acknowledgedAt = deliveredAt + period;
    await f.advance(acknowledgedAt - 1);
    assert.ok(f.queue.pending); assert.deepEqual(f.queue.ids, []);
    assert.match(f.events.at(-1).message, /Warte auf die Bestätigung/);
    f.receipt({ state: 'applied', projectionReady: true, wishActive: true });
    await f.advance(acknowledgedAt + 1000);
    assert.equal(f.queue.pending, null); assert.deepEqual(f.queue.ids, ['synthetic-track']);
    assert.equal(f.submits.length, 1); assert.equal(f.refreshes, 1);
    assert.match(f.events.at(-1).feedbacks[0].message, /bestätigt/);
    await f.advance(acknowledgedAt + 12000);
    assert.deepEqual(f.queue.ids, ['synthetic-track']); assert.equal(f.writes, 2);
    f.controller.setIdentity('');
  });
}

test('Frühe Quittung wartet auf Projektion; die schnellere Statusabfrage erzeugt keine zweite Übermittlung', async () => {
  const f = await fixture(); await f.begin();
  f.receipt({ state: 'applied', projectionReady: false, wishActive: null });
  await f.advance(9000);
  assert.ok(f.queue.pending); assert.deepEqual(f.queue.ids, []); assert.equal(f.refreshes, 0);
  assert.match(f.events.at(-1).message, /Wunschliste wird aktualisiert/);
  f.receipt({ projectionReady: true, wishActive: true }); await f.advance(10000);
  assert.deepEqual(f.queue.ids, ['synthetic-track']); assert.equal(f.submits.length, 1);
  assert.deepEqual(f.reads, [0, 0, ...Array.from({length:10},(_,i)=>(i+1)*1000)]);
  await f.advance(39999); assert.equal(f.reads.at(-1),10000,'ohne offenen Beleg keine sekündliche zusätzliche Statusabfrage');
  f.controller.setIdentity('');
});

test('Verzögerte Quittung nach Verbindungs- und Freigabeverlust bleibt bis zur Serverentscheidung offen', async () => {
  const f = await fixture(); await f.begin(); f.setFailure(true);
  await f.advance(60000);
  assert.ok(f.queue.pending); assert.deepEqual(f.queue.ids, []); assert.equal(f.events.at(-1).error, true);
  f.setFailure(false); f.setAvailable(false); await f.advance(117000);
  assert.ok(f.queue.pending); assert.deepEqual(f.queue.ids, []); assert.equal(f.submits.length, 1);
  f.receipt({ state: 'applied', projectionReady: true, wishActive: true }); await f.advance(120000);
  assert.deepEqual(f.queue.ids, ['synthetic-track']); assert.equal(f.events.at(-1).error, false);
  assert.equal(f.events.at(-1).available, false);
  f.controller.setIdentity('');
});

test('Die unveränderte Auftragsfrist bleibt maßgeblich und erzeugt bei Ablauf keine lokale Aufnahme', async () => {
  const f = await fixture(); await f.begin(); await f.advance(117000);
  assert.ok(f.queue.pending);
  f.receipt({ state: 'expired' }); await f.advance(120000);
  assert.equal(f.queue.pending, null); assert.deepEqual(f.queue.ids, []);
  assert.match(f.events.at(-1).message, /abgelaufen/); assert.equal(f.submits.length, 1);
  f.controller.setIdentity('');
});

test('Langsame Statusantworten überlappen nicht; Abmelden verwirft verspätete Quittungen', async () => {
  const f = await fixture(); await f.begin(); f.block();
  await f.advance(3000); await f.advance(18000);
  await Promise.all([f.controller.refresh(), f.controller.refresh()]);
  assert.equal(f.maxActiveReads, 1); assert.equal(f.submits.length, 1);
  f.controller.setIdentity('');
  f.receipt({ state: 'applied', projectionReady: true, wishActive: true }); f.unblock(); await tick();
  assert.deepEqual(f.queue.ids, []); assert.ok(f.queue.pending);
  assert.equal(f.events.at(-1).pending, true); assert.deepEqual(f.events.at(-1).feedbacks, []);
  const reads = f.reads.length; await f.advance(60000); assert.equal(f.reads.length, reads);
});
