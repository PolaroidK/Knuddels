const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { createWishQueue } = require('../../../src/wish-queue');
const { createStudioWishActions } = require('../../../src/studio-wish-actions');
const { createSettingsStore } = require('../../../src/settings-store');
const { createLibraryIpc } = require('../../../src/library-ipc');
const { createFirebaseProfileClient } = require('../../../src/firebase-profile-client');
require('../../hilfen/wunschtakt.cjs');
const tick = () => new Promise(resolve => setImmediate(resolve));
const wish = { submissionId: 'knuddels:42', state: 'queued', position: 1, sourceUpdatedAt: 1000, text: 'Prüftitel' };
function pending(changes = {}, options = {}) {
  return { input: { operation: 'submit', requestId: randomUUID(), submissionId: wish.submissionId, action: 'accept',
    expectedState: 'queued', expectedPosition: 1, expectedSourceUpdatedAt: 1000, issuedAt: Date.now(), beforeSubmissionId: null, ...changes },
  trackId: 'music-a', placement: { kind: 'end' }, entryId: null, ...options };
}
test('Alte ID-Warteschlangen bleiben lesbar; stabile Einträge überstehen Verschieben und Neustart', () => {
  const model = createWishQueue(); model.restore(['music-a', 'music-b'], null);
  const ids = model.entries.map(entry => entry.id);
  model.move(0, 1);
  assert.deepEqual(model.ids, ['music-b', 'music-a']);
  const restored = createWishQueue(); restored.restore(model.ids, model.snapshot());
  assert.deepEqual(restored.entries.map(entry => entry.id), ids.reverse());
});
test('Bestätigte Wunschübernahme ist nach Neustart und mehrfacher Bestätigung idempotent', () => {
  const model = createWishQueue(), input = pending();
  model.setPending(input); const stored = model.snapshot();
  const restarted = createWishQueue(); restarted.restore([], stored);
  restarted.applyPending(); restarted.setPending(input); restarted.applyPending();
  assert.deepEqual(restarted.ids, ['music-a']);
  assert.equal(restarted.entries[0].wishId, wish.submissionId);
});
test('Bestätigte Annahme hängt die Aufnahme an und bietet keinen Einfügeanker', () => {
  const model = createWishQueue(); model.insert(['music-b', 'music-c']);
  assert.throws(() => model.setPending(pending({}, { placement: { kind: 'before', beforeId: model.entries[0].id } })), /ungültig/);
  assert.throws(() => model.setPending(pending({ action: 'move' })), /ungültig/);
  model.setPending(pending()); model.insert(['music-d'], 0); model.applyPending();
  assert.deepEqual(model.ids, ['music-d', 'music-b', 'music-c', 'music-a']);
});

test('Wunschmeldungen sortieren die Musikwarteschlange nicht um', () => {
  const model = createWishQueue();
  model.insert(['music-a'], 0, 'knuddels:42'); model.insert(['normal']); model.insert(['music-b'], 2, 'knuddels:43');
  model.reconcile([{ ...wish, position: 2 }, { ...wish, submissionId: 'knuddels:43', position: 1 }]);
  assert.deepEqual(model.ids, ['music-a', 'normal', 'music-b']);
  model.move(0, 2); assert.deepEqual(model.ids, ['music-a', 'normal', 'music-b']);
});

test('Native Entfernung entfernt nur den verknüpften kommenden Titel; laufende Decks werden nicht berührt', () => {
  const model = createWishQueue(); model.insert(['music-a'], 0, wish.submissionId); model.insert(['normal']);
  model.reconcile([]); assert.deepEqual(model.ids, ['normal']);
});
test('Vom Mixpilot ins Deck übernommene Wünsche bleiben gegen erneutes Einplanen geschützt', () => {
  const model = createWishQueue(); model.insert(['music-a'], 0, wish.submissionId);
  model.consumeHead(); assert.equal(model.hasWish(wish.submissionId), true);
  const restored = createWishQueue(); restored.restore(model.ids, model.snapshot());
  assert.equal(restored.hasWish(wish.submissionId), true);
  restored.setPending(pending({ action: 'defer' }, { trackId: null })); restored.applyPending();
  assert.equal(restored.hasWish(wish.submissionId), false);
});
test('Lokales Entfernen bleibt von gemeinsamem Verwerfen getrennt', () => {
  const model = createWishQueue(); model.insert(['music-a'], 0, wish.submissionId);
  model.remove(0); assert.equal(model.hasWish(wish.submissionId), false);
  assert.deepEqual(model.snapshot().handledRequestIds, []);
});
test('Ein älteres Cloudprofil darf gemeinsam entfernte Wunschstücke nicht nach Neustart erneut einspielen', () => {
  const model = createWishQueue(); model.insert(['music-a'], 0, wish.submissionId); model.reconcile([]);
  const restored = createWishQueue(); restored.restore(model.ids, model.snapshot());
  assert.equal(restored.prefersLocalQueue, true); assert.deepEqual(restored.ids, []);
  restored.restore([], null); assert.equal(restored.prefersLocalQueue, false, 'ein anderes Kontoprofil erhält keinen alten Vorrang');
});
test('Ein bereits gemeinsam entfernter Wunsch wird nach verspäteter Annahmequittung nicht neu eingeplant', () => {
  const model = createWishQueue(); model.setPending(pending()); model.applyPending({ wishActive: false });
  assert.deepEqual(model.ids, []); assert.equal(model.pending, null);
});
test('Beschädigte Zuordnungen werden abgewiesen statt als leere Warteschlange übernommen', () => {
  const model = createWishQueue(); model.insert(['music-a']); const state = model.snapshot();
  state.entries[0].trackId = 'anderer-titel';
  assert.throws(() => model.restore(['music-a'], state), /ungültig/);
  assert.deepEqual(model.ids, ['music-a']);
});
test('Tatsächliche IPC-Speicherung schreibt Warteschlange und Wiederaufnahmeauftrag atomar im lokalen Profil', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'mischwerk-wish-actions-'));
  try {
    const store = createSettingsStore(path.join(directory, 'settings.json')), handlers = new Map();
    const model = createWishQueue(); model.insert(['music-a']); model.setPending(pending());
    createLibraryIpc({ ipcMain: { handle: (key, handler) => handlers.set(key, handler) },
      mediaFiles: new Map([['music-a', 'synthetisch.mp3']]), jingleFiles: new Map(),
      readStoredSettings: store.read, saveStoredSettings: store.save }).register();
    await handlers.get('queue:save')({}, [...model.ids], model.snapshot());
    const state = await handlers.get('queue:load-wish-state')();
    assert.deepEqual(state.pendingAction, model.pending);
    assert.deepEqual((await store.read()).library.queue, model.ids);
    const before = await fs.readFile(path.join(directory, 'settings.json'));
    const invalid = model.snapshot(); invalid.entries = [];
    await assert.rejects(handlers.get('queue:save')({}, model.ids, invalid), /nicht gespeichert/);
    assert.deepEqual(await fs.readFile(path.join(directory, 'settings.json')), before);
  } finally {
    if (!directory.startsWith(path.join(os.tmpdir(), 'mischwerk-wish-actions-'))) throw Error('Ungültiger Prüfpfad');
    await fs.rm(directory, { recursive: true, force: true });
  }
});
function controllerFixture() {
  const model = createWishQueue(), events = [], requests = [];
  let receipt = null, saved = true, failTransport = false, resolveStatus = null;
  let wishes = [{ ...wish }], changed = 0, refreshed = true;
  const api = {
    async loadStudioWishActions(requestIds) {
      if (resolveStatus) await resolveStatus;
      return { available: true, serverTime: Date.now(), commands: requestIds.length && receipt ? [receipt] : [] };
    },
    async submitStudioWishAction(input) {
      requests.push(input); assert.ok(model.pending, 'vor HTTP-Aufruf muss der Wiederaufnahmeauftrag existieren');
      if (failTransport) throw Error('Die Verbindung wurde unterbrochen.');
      receipt = { requestId: input.requestId, submissionId: input.submissionId, action: input.action, state: 'pending', reason: null };
      return receipt;
    },
  };
  const controller = createStudioWishActions({ api, queue: model, persist: async () => saved,
    refreshWishes: async () => refreshed, getWishes: () => wishes, getTrack: id => id === 'music-a' ? { id } : null,
    onChange: state => events.push({ ...state }), onQueueChange: () => changed++, schedule: () => 1, cancel() {} });
  return { model, controller, events, requests, setReceipt: value => { receipt = { ...receipt, ...value }; },
    setSaved: value => { saved = value; }, setFail: value => { failTransport = value; }, setRefreshed: value => { refreshed = value; },
    setWishes: value => { wishes = value; }, get changed() { return changed; },
    async start() { controller.setIdentity('synthetischer-dj'); await tick(); },
  };
}
test('Doppelklick und ausstehende native Bestätigung verändern die Musikwarteschlange nicht', async () => {
  const f = controllerFixture(); await f.start();
  await Promise.all([f.controller.begin(wish.submissionId, 'accept', 'music-a'), f.controller.begin(wish.submissionId, 'accept', 'music-a')]);
  assert.equal(f.requests.length, 1); assert.deepEqual(f.model.ids, []);
  await f.controller.refresh(); assert.deepEqual(f.model.ids, []);
  f.setReceipt({ state: 'applied', projectionReady: false, wishActive: null });
  await f.controller.refresh(); assert.deepEqual(f.model.ids, []);
  f.setReceipt({ projectionReady: true, wishActive: true }); await f.controller.refresh();
  assert.deepEqual(f.model.ids, ['music-a']); assert.equal(f.model.pending, null);
  await f.controller.refresh(); assert.deepEqual(f.model.ids, ['music-a']);
});
test('Frühere Aktionen werden nur über historische Belege geklärt und nie erneut eingereicht', async () => {
  for (const action of ['defer','playing','discard']) {
    const f = controllerFixture(); await f.start();
    const old = pending({contractVersion:2,action,expectedWishRevision:1},{trackId:null});
    f.model.setPending(old); await f.controller.refresh();
    assert.equal(f.requests.length,0); assert.ok(f.model.pending);
    f.setReceipt({requestId:old.input.requestId,submissionId:wish.submissionId,action,state:'applied',projectionReady:true,wishActive:action!=='discard'});
    await f.controller.refresh(); assert.equal(f.model.pending,null); assert.deepEqual(f.model.ids,[]);
    assert.equal(f.requests.length,0); assert.match(f.events.at(-1).message,/bestätigt/);
    f.controller.setIdentity('');
  }
  const f=controllerFixture();await f.start();
  for (const action of ['defer','playing','discard','unbekannt']) await f.controller.begin(wish.submissionId,action);
  assert.equal(f.requests.length,0); assert.equal(f.model.pending,null); f.controller.setIdentity('');
});
test('Native Konflikte bleiben sichtbar und erzeugen keine lokale Einplanung', async () => {
  const f = controllerFixture(); await f.start(); await f.controller.begin(wish.submissionId, 'accept', 'music-a');
  f.setReceipt({ state: 'rejected', reason: 'stale_wish' }); await f.controller.refresh();
  assert.deepEqual(f.model.ids, []); assert.equal(f.model.pending, null);
  assert.match(f.events.at(-1).message, /inzwischen in der Wunschliste geändert/);
  assert.equal(f.events.at(-1).submissionId, wish.submissionId);
  assert.equal(f.events.at(-1).feedbacks[0].error, true);
});

test('Rückmeldungen bleiben bei ihrem Wunsch, wenn ein anderer bearbeitet wird, und verschwinden beim Kontowechsel', async () => {
  const f = controllerFixture(), other = { ...wish, submissionId: 'knuddels:43', position: 2 };
  f.setWishes([{ ...wish }, other]); await f.start();
  await f.controller.begin(wish.submissionId, 'accept');
  f.setReceipt({ state: 'applied', projectionReady: true, wishActive: true }); await f.controller.refresh();
  await f.controller.begin(other.submissionId, 'prepare');
  let feedbacks = f.events.at(-1).feedbacks;
  assert.match(feedbacks.find(item => item.submissionId === wish.submissionId).message, /bestätigt/);
  assert.equal(feedbacks.find(item => item.submissionId === wish.submissionId).pending, false);
  assert.match(feedbacks.find(item => item.submissionId === other.submissionId).message, /Warte/);
  f.setReceipt({ state: 'rejected', reason: 'stale_wish' }); await f.controller.refresh();
  feedbacks = f.events.at(-1).feedbacks;
  assert.equal(feedbacks.find(item => item.submissionId === wish.submissionId).error, false);
  assert.match(feedbacks.find(item => item.submissionId === other.submissionId).message, /inzwischen/);
  f.controller.setIdentity('');
  assert.deepEqual(f.events.at(-1).feedbacks, []); assert.equal(f.events.at(-1).submissionId, '');
});

test('Annehmen ohne passende Aufnahme bestätigt nur den Wunsch und fügt keinen Musiktitel hinzu', async () => {
  const f = controllerFixture(); await f.start();
  await f.controller.begin(wish.submissionId, 'accept');
  assert.equal(f.requests.length, 1); assert.equal(f.requests[0].action, 'accept');
  assert.deepEqual(f.model.ids, []);
  f.setReceipt({ state: 'applied', projectionReady: true, wishActive: true });
  await f.controller.refresh();
  assert.deepEqual(f.model.ids, []); assert.equal(f.model.pending, null);
});
test('Fehlgeschlagenes lokales Vormerken verhindert jeden externen Auftrag', async () => {
  const f = controllerFixture(); await f.start(); f.setSaved(false);
  await f.controller.begin(wish.submissionId, 'accept', 'music-a');
  assert.equal(f.requests.length, 0); assert.equal(f.model.pending, null);
});
test('Nach verlorener Übermittlung wird dieselbe Auftragskennung wiederverwendet', async () => {
  const f = controllerFixture(); await f.start(); f.setFail(true);
  await f.controller.begin(wish.submissionId, 'accept', 'music-a');
  const id = f.model.pending.input.requestId; f.setFail(false); await f.controller.refresh();
  assert.equal(f.requests.length, 2); assert.equal(f.requests[1].requestId, id); assert.deepEqual(f.model.ids, []);
});
test('Native Bestätigung bei lokaler Speicherstörung bleibt zur sicheren Wiederaufnahme vorgemerkt', async () => {
  const f = controllerFixture(); await f.start(); await f.controller.begin(wish.submissionId, 'accept', 'music-a');
  f.setReceipt({ state: 'applied', projectionReady: true, wishActive: true }); f.setSaved(false);
  await f.controller.refresh(); assert.deepEqual(f.model.ids, []); assert.ok(f.model.pending);
  f.setSaved(true); await f.controller.refresh(); assert.deepEqual(f.model.ids, ['music-a']);
});
test('Fehlgeschlagener Listenabgleich nach Bestätigung verwendet keine veraltete Reihenfolge', async () => {
  const f = controllerFixture(); await f.start(); await f.controller.begin(wish.submissionId, 'accept', 'music-a');
  f.setReceipt({ state: 'applied', projectionReady: true, wishActive: true }); f.setRefreshed(false);
  await f.controller.refresh(); assert.deepEqual(f.model.ids, []); assert.ok(f.model.pending);
});
test('Abmelden verwirft verspätete Bestätigungen in der Oberfläche', async () => {
  const f = controllerFixture(); await f.start(); await f.controller.begin(wish.submissionId, 'accept', 'music-a');
  f.controller.setIdentity(''); f.setReceipt({ state: 'applied', projectionReady: true, wishActive: true });
  await f.controller.refresh(); assert.deepEqual(f.model.ids, []); assert.ok(f.model.pending);
});
test('HTTP-Client verwendet Firebase-Anmeldung und deutsche Fachfehler', async () => {
  let sent;
  const client = createFirebaseProfileClient({ apiKey: 'synthetisch', projectId: 'demo-radio-mischwerk',
    fetchImpl: async (url, options) => {
      if (url.includes('accounts:signInWithPassword')) return { ok: true, json: async () => ({ localId: 'studio-dj', idToken: 'synthetisches-token', refreshToken: 'synthetisch', email: 'dj@example.invalid' }) };
      assert.match(url, /europe-west3-demo-radio-mischwerk.*studioWishAction$/);
      assert.equal(options.headers.Authorization, 'Bearer synthetisches-token'); sent = JSON.parse(options.body);
      return { ok: false, status: 409, json: async () => ({ error: { code: 'stale_wish' } }) };
    } });
  await client.signIn('dj@example.invalid', 'synthetisches-passwort');
  const input = pending({ contractVersion: 2, expectedWishRevision: 1000 }).input;
  await assert.rejects(client.studioWishRequestV2(input), /Der Wunsch wurde inzwischen geändert/);
  assert.deepEqual(sent, input);
});
test('HTTP-Client: status darf bestätigte Belege mit nachlaufender Projektion melden, submit nicht', async () => {
  let reply;
  const client = createFirebaseProfileClient({ apiKey: 'synthetisch', projectId: 'demo-radio-mischwerk',
    fetchImpl: async (url) => {
      if (url.includes('accounts:signInWithPassword')) return { ok: true, json: async () => ({ localId: 'studio-dj', idToken: 'synthetisches-token', refreshToken: 'synthetisch', email: 'dj@example.invalid' }) };
      return { ok: true, status: 200, json: async () => ({ contractVersion: 2, serverTime: 1, ...reply }) };
    } });
  await client.signIn('dj@example.invalid', 'synthetisches-passwort');
  const input = pending({ contractVersion: 2, expectedWishRevision: 1 }).input;
  const base = { requestId: input.requestId, submissionId: input.submissionId, action: input.action, state: 'applied' };
  const status = { contractVersion: 2, operation: 'status', requestIds: [input.requestId] };
  for (const wishActive of [null, true]) {
    reply = { available: true, commands: [{ ...base, projectionReady: false, wishActive }] };
    assert.equal((await client.studioWishRequestV2(status)).commands[0].projectionReady, false);
  }
  reply = { available: true, commands: [{ ...base, projectionReady: false, wishActive: 'ja' }] };
  await assert.rejects(client.studioWishRequestV2(status), /Wunschbestätigung ist unvollständig/);
  reply = { available: true, commands: [{ ...base, projectionReady: true, wishActive: null }] };
  await assert.rejects(client.studioWishRequestV2(status), /Wunschbestätigung ist unvollständig/);
  reply = { ...base, projectionReady: false, wishActive: null };
  await assert.rejects(client.studioWishRequestV2(input), /passt nicht zum übermittelten Auftrag/);
  reply = { ...base, projectionReady: true, wishActive: true };
  assert.equal((await client.studioWishRequestV2(input)).projectionReady, true);
});
test('Warteschlange: ein Startfehler legt Titel und Wunschzuordnung vollständig zurück', () => {
  let sequence = 0;
  const queue = createWishQueue({ randomId: () => `00000000-0000-4000-8000-${String(++sequence).padStart(12, '0')}` });
  queue.insert(['wunsch'], 0, 'wish-1');
  queue.insert(['danach']);
  const before = queue.snapshot();
  const item = queue.consumeHead();
  assert.deepEqual(queue.snapshot().departedWishIds, ['wish-1']);
  assert.equal(queue.returnHead(item), true);
  assert.deepEqual(queue.snapshot(), before);
  assert.deepEqual(queue.ids, ['wunsch', 'danach']);
  assert.equal(queue.returnHead(item), false, 'kein doppelter Eintrag');
  queue.reconcile([{ submissionId: 'wish-1' }]);
  assert.deepEqual(queue.ids, ['wunsch', 'danach'], 'der Wunschabgleich behält den zurückgelegten Titel');
  const restored = createWishQueue();
  restored.restore(queue.ids, queue.snapshot());
  assert.deepEqual(restored.ids, ['wunsch', 'danach'], 'der gespeicherte Stand bleibt lesbar');
});
