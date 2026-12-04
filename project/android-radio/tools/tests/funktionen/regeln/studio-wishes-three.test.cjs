'use strict';
const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { randomUUID } = require('node:crypto');
const admin = require('node:module').createRequire(path.resolve(__dirname, '../../../../firebase/functions-publish/package.json'));
const { initializeApp, deleteApp } = admin('firebase-admin/app');
const { getFirestore, Timestamp, FieldValue } = admin('firebase-admin/firestore');
const { getAuth } = admin('firebase-admin/auth');
const { loadHandlers } = require('../../../../firebase/test-support/relay-fixture.cjs');
const { seed, HARNESS_KEY } = require('../../../studio-v2-emulator-harness.cjs');
const C = require('../../../../firebase/functions/studio-contract');
let app, db, auth, accounts, handlers, session, queryReads;
const metrics = [];
before(() => {
  if (!/^demo-/.test(process.env.GCLOUD_PROJECT ?? '') || !/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? '')
      || !/^127\.0\.0\.1:\d+$/.test(process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '')) throw Error('Nur lokale Emulatoren mit Demoprojekt zulässig');
  app = initializeApp({ projectId: process.env.GCLOUD_PROJECT }, 'three-actions-tests'); db = getFirestore(app); auth = getAuth(app);
  const originalRun = db.runTransaction.bind(db);
  db.runTransaction = (fn, options) => originalRun(tx => fn(new Proxy(tx, { get(target, key) {
    if (key === 'get') return ref => { if (typeof ref.where === 'function') queryReads++; return target.get(ref); };
    const value = target[key]; return typeof value === 'function' ? value.bind(target) : value;
  } })), options);
});
beforeEach(async () => {
  assert.equal((await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${process.env.GCLOUD_PROJECT}/databases/(default)/documents`, { method: 'DELETE' })).status, 200);
  accounts = await seed(db, auth, process.env.GCLOUD_PROJECT);
  handlers = loadHandlers(db, { Timestamp, FieldValue }, { get now() { return Date.now(); } }, [], { auth, key: HARNESS_KEY }).handlers;
  queryReads = 0;
  session = (await broadcast('acquire', { expectedRevision: 0 })).broadcast;
  session = (await broadcast('confirmConnection', { ...bound(), expectedRevision: session.revision, connectionGeneration: randomUUID(),
    evidence: { confirmationSeq: 1, pcmFrames: 48000, sourceAudioBytes: 4000, progressAgeMs: 0 } })).broadcast;
});
after(async () => {
  const work = process.env.STUDIO_V2_FIXTURE_DIR ?? require('node:os').tmpdir();
  fs.writeFileSync(path.join(work, 'commit-measurements.json'), JSON.stringify({ environment: 'isolated-real-auth-firestore',
    timingStart: 'owning-handler-entry', nativeOutboxSchedulingIncluded: false, functionsMiddlewareEmulated: false,
    studioUiMeasuredHere: false, normalStudioPollingMillis: 5000, measurements: metrics }, null, 2));
  await db.terminate(); await deleteApp(app);
});
const bound = () => ({ sessionId: session.sessionId, authorityEpoch: session.authorityEpoch, targetBindingRevision: session.targetBindingRevision });
async function http(name, body, user = accounts[0]) {
  const result = { status: 200 };
  const response = { set() { return this; }, status(value) { result.status = value; return this; }, json(value) { result.body = value; return this; } };
  await handlers[name]({ method: 'POST', body, get: () => 'Bearer ' + user.idToken }, response); return result;
}
async function broadcast(operation, fields) {
  const result = await http('studioBroadcastAction', { contractVersion: 2, operation, requestId: randomUUID(), ...fields });
  assert.equal(result.status, 200, JSON.stringify(result.body)); return result.body;
}
const packet = fields => ({ contractVersion: 2, transportId: 'synthetic-three-actions', requestId: randomUUID(),
  wishSubmissions: [], ownWishQueries: [], ownerDeletions: [], eventCursor: null, nickAccessCursor: null, ...fields });
async function native(body) {
  const serialized = JSON.stringify(body), ts = String(Date.now()), nonce = randomUUID().replaceAll('-', '').slice(0, 16);
  const sig = require('node:crypto').createHmac('sha256', HARNESS_KEY).update(`v1.${ts}.${nonce}.${serialized}`, 'utf8').digest('hex');
  const fields = { payload: serialized, ts, nonce, sig };
  const result = { status: 200 }, request = { method: 'POST', body: fields, rawBody: Buffer.from(new URLSearchParams(fields).toString()),
    get: name => name.toLowerCase() === 'content-type' ? 'application/x-www-form-urlencoded' : undefined };
  const response = { set() { return this; }, status(value) { result.status = value; return this; }, json(value) { result.body = value; return this; } };
  await handlers.publishKnuddelsState(request, response); return result;
}
async function page(fields = {}, user) { return http('studioWishAction', { contractVersion: 2, operation: 'queuePage', cursor: null, ...fields }, user); }
async function add(id = 'three', owner = C.hash(id)) {
  const result = await native(packet({ wishSubmissions: [{ submissionId: 'knuddels:' + id, ownerKey: owner, text: 'Original – Wunsch', displayName: null }] }));
  assert.equal(result.status, 200); assert.equal(result.body.wishReceipts[0].accepted, true); return result.body.wishReceipts[0];
}
const request = (action, item, requestId = randomUUID()) => ({ contractVersion: 2, operation: 'submit', requestId,
  ...bound(), submissionId: item.submissionId, action, expectedWishRevision: item.wishRevision });
test('Nur drei neue Aktionen; historische Zustände und ausgeschiedene Commitbelege bleiben erhalten', async () => {
  await add(); let item = (await page()).body.items[0];
  for (const action of ['defer', 'playing', 'discard']) {
    const input = request(action, item), rejected = await http('studioWishAction', input);
    assert.equal(rejected.status, 409); assert.equal(rejected.body.error.code, 'action_retired');
    const ref = db.doc('liveStudioWishCommands/' + C.hash(accounts[0].uid + ':' + input.requestId));
    const original = { requestId: input.requestId, submissionId: item.submissionId, action, state: 'applied', projectionReady: true, wishActive: true };
    await ref.set({ uid: accounts[0].uid, requestId: input.requestId, digest: C.digest(input), result: original });
    assert.deepEqual((await http('studioWishAction', input)).body, original);
  }
  await db.doc('liveStudioWishes/' + C.hash(item.submissionId)).update({ state: 'playing' });
  const prepared = await http('studioWishAction', request('prepare', item)); assert.equal(prepared.status, 200);
  item = (await page()).body.items[0]; assert.equal(item.state, 'playing'); assert.equal(item.text, 'Original – Wunsch');
  assert.equal((await http('studioWishAction', request('accept', item))).status, 200);
  item = (await page()).body.items[0]; assert.equal(item.state, 'playing'); assert.equal(item.received, true);
  assert.equal((await http('studioWishAction', request('done', item))).status, 200);
  assert.equal((await page()).body.items.length, 0);
  const own = await native(packet({ ownWishQueries: [{ submissionId: item.submissionId, ownerKey: C.hash('three') }] }));
  assert.equal(own.body.ownWishStatuses[0].state, 'done');
  await add('not-played');
  const erased = await native(packet({ ownerDeletions: [{ requestId: randomUUID(), ownerKey: C.hash('not-played') }] }));
  assert.equal(erased.body.deletionReceipts[0].applied, true);
  assert.equal((await db.doc('liveStudioWishes/' + C.hash('knuddels:not-played')).get()).data().state, 'discarded');
});
test('Unverändert-Beleg liest keine Wunschzeilen und bleibt an frische Auth-/Sitzungsprüfung gebunden', async () => {
  await add(); const first = (await page()).body; assert.equal(first.unchanged, false); assert.match(first.queueToken, /^[a-f0-9]{64}$/);
  queryReads = 0;
  const begin = performance.now(), unchanged = (await page({ knownQueueToken: first.queueToken })).body;
  assert.equal(unchanged.unchanged, true); assert.equal(queryReads, 0); assert.ok(JSON.stringify(unchanged).length < 500);
  metrics.push({ case: 'unchanged', milliseconds: performance.now() - begin, privateQueueQueryReads: queryReads });
  await broadcast('heartbeat', { ...bound(), connectionGeneration: session.connectionGeneration,
    evidence: { confirmationSeq: 2, pcmFrames: 96000, sourceAudioBytes: 8000, progressAgeMs: 0 } });
  assert.equal((await page({ knownQueueToken: first.queueToken })).body.unchanged, true);
  assert.equal((await page({ knownQueueToken: first.queueToken }, accounts[1])).status, 403);
  await db.doc('accountPermissions/' + accounts[0].uid).update({ enabled: false });
  assert.equal((await page({ knownQueueToken: first.queueToken })).status, 403);
  const unavailable = await http('studioWishAction', { contractVersion: 2, operation: 'status' });
  assert.equal(unavailable.body.available, false); assert.equal(unavailable.body.queueToken, null);
});
test('Web, Android und signierter Nativeweg sind unmittelbar nach Commit zentral lesbar', async () => {
  for (const origin of ['web', 'android', 'knuddels']) {
    const id = origin === 'knuddels' ? 'knuddels:measure-native' : 'measure-' + origin;
    const started = performance.now(); let receipt;
    if (origin === 'knuddels') receipt = (await native(packet({ wishSubmissions: [{ submissionId: id, ownerKey: C.hash('measure-native'), text: 'Zeitmessung – Original', displayName: null }] }))).body.wishReceipts[0];
    else receipt = await handlers.submitWish({ auth: { uid: 'synthetic-listener-' + origin }, app: { appId: 'synthetic-' + origin },
      data: { submissionId: id, text: 'Zeitmessung – Original', displayName: null, origin } });
    const committed = performance.now(); assert.equal(receipt.accepted, true); assert.equal(receipt.state, 'queued');
    const revision = (await db.doc('station/current').get()).data().queueRevision;
    const visible = (await page()).body;
    assert.ok(visible.items.some(x => x.submissionId === id && x.origin === origin));
    assert.equal(visible.queueRevision, revision);
    const ended = performance.now();
    metrics.push({ origin, commitResponseMillis: committed - started, firstQueueVisibleMillis: ended - started,
      postCommitReadMillis: ended - committed, queueRevision: revision, nativeForwardingWaitMillis: 0 });
    assert.ok(ended - started < 10000, 'Lokaler Nachweis überschreitet zehn Sekunden, keine Sekunden-SLA ableiten');
  }
  assert.equal((await db.collection('pendingWishes').count().get()).data().count, 0);
  assert.equal((await db.collection('liveStudioWishOutbox').count().get()).data().count, 0);
  const head = (await page()).body.items[0];
  assert.equal((await http('studioWishAction', request('done', head))).status, 200);
  const ownAndroid = await handlers.getWishStatus({ auth: { uid: 'synthetic-listener-android' }, data: { submissionId: 'measure-android' } });
  assert.equal(ownAndroid.position, 1, 'Kanonischer eigener Platz folgt der Entnahme sofort, ohne Folgezeilen umzuschreiben');
});
test('Verlorene Antwort und gleichzeitige Wiederholung erzeugen keinen zweiten Wunsch oder Revisionssprung', async () => {
  const body = packet({ wishSubmissions: [{ submissionId: 'knuddels:lost', ownerKey: C.hash('lost'), text: 'Antwortverlust – Original', displayName: null }] });
  const begin = performance.now(); await native(body); // Antwort absichtlich nicht als Clientbestätigung verwenden.
  const settled = await Promise.all([native(body), native(body)]);
  assert.ok(settled.every(x => x.status === 200 && x.body.wishReceipts[0].accepted));
  assert.equal((await db.collection('liveStudioWishes').count().get()).data().count, 1);
  assert.equal((await db.doc('studioQueue/current').get()).data().revision, 1);
  metrics.push({ case: 'lost-response-and-busy-retry', milliseconds: performance.now() - begin, committedWishes: 1 });
  const fresh = packet({ wishSubmissions: [{ submissionId: 'knuddels:concurrent-new', ownerKey: C.hash('concurrent-new'), text: 'Gleichzeitiger Eingang – Original', displayName: null }] });
  const busyStarted = performance.now(), busy = await Promise.all([native(fresh), native(fresh)]);
  assert.ok(busy.every(x => x.status === 200 && x.body.wishReceipts[0].accepted));
  assert.equal((await db.collection('liveStudioWishes').count().get()).data().count, 2);
  assert.equal((await db.doc('studioQueue/current').get()).data().revision, 2);
  metrics.push({ case: 'fresh-concurrent-submit', milliseconds: performance.now() - busyStarted, duplicateCommits: 0 });
});
test('447-Anzeigefelder bleiben ohne zentrale Schreibwirkung, auch bei vorbereitetem Legacyabgleich', async () => {
  const station = db.doc('station/current');
  await station.set({ ticker: { enabled: true, text: 'Vorhandene Anzeige', speed: 48, direction: 'left' }, tickerUpdatedAt: Timestamp.now() }, { merge: true });
  const before = await station.get(), sent = packet({ nativeConfig: { ticker: { invalid: 'Kein neuer zentraler Writer' } }, station: { onAir: true, topic: 'Nicht übernehmen' } });
  assert.equal((await native(sent)).status, 200);
  assert.equal(C.targetVersion(await station.get()), C.targetVersion(before));
  assert.equal((await station.get()).data().ticker.text, 'Vorhandene Anzeige');
  await db.doc(C.PROTOCOL).set({ authority: 'legacy', frozen: false }); await db.doc(C.BROADCAST).delete();
  await db.doc('studioMigrationBridge/current').set({ phase: 'importing', migrationId: 'synthetic-only', sourceNamespace: 'synthetic-three-actions' });
  // Ohne Protokollepoche gibt es keinen öffentlichen Senderstand; es wird kein Ersatzwert erfunden.
  const missingEpoch = await native(packet({ nativeConfig: { ticker: null } }));
  assert.equal(missingEpoch.status, 503); assert.equal(missingEpoch.body.error.code, 'protocol_unavailable');
  await db.doc('studioMigrationBridge/current').delete();
  await db.doc(C.PROTOCOL).set({ authority: 'legacy', protocolEpoch: 'synthetic-legacy-epoch', frozen: false });
  const denied = await native(packet({ nativeConfig: 'Altes Anzeigeformat' }));
  assert.equal(denied.status, 409); assert.equal(denied.body.error.code, 'session_conflict');
  await db.doc('studioMigrationBridge/current').set({ phase: 'importing', migrationId: 'synthetic-only', sourceNamespace: 'synthetic-three-actions' });
  const prepared = await native(packet({ nativeConfig: { ticker: null } })); assert.equal(prepared.status, 200);
  assert.equal((await station.get()).data().ticker.text, 'Vorhandene Anzeige');
});
