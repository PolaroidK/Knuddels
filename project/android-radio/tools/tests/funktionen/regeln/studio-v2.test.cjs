'use strict';
const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const admin = require('node:module').createRequire(path.resolve(__dirname, '../../../../firebase/functions-publish/package.json'));
const { initializeApp, deleteApp } = admin('firebase-admin/app');
const { getFirestore, Timestamp, FieldValue } = admin('firebase-admin/firestore');
const { getAuth } = admin('firebase-admin/auth');
const { loadHandlers, signedRequest } = require('../../../../firebase/test-support/relay-fixture.cjs');
const { seed, localOnly } = require('../../../studio-v2-emulator-harness.cjs');
const { createQueue } = require('../../../../firebase/functions/studio-queue');
const { createMigration } = require('../../../../firebase/functions/studio-migration');
const { createPermissions } = require('../../../../firebase/functions/permissions');
const { createStudioAccess } = require('../../../../firebase/functions/studio-access');
const { createRelayV2 } = require('../../../../firebase/functions-publish/studio-relay-v2');
const C = require('../../../../firebase/functions/studio-contract');
let app, db, auth, accounts, handlers, clock, queue, migration, relay;
const fresh = () => ({ confirmationSeq: 1, pcmFrames: 48000, sourceAudioBytes: 4000, progressAgeMs: 0 });
before(() => { localOnly(); app = initializeApp({ projectId: process.env.GCLOUD_PROJECT }, 'studio-v2-tests'); db = getFirestore(app); auth = getAuth(app); });
beforeEach(async () => {
  const reset = await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${process.env.GCLOUD_PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
  assert.equal(reset.status, 200);
  accounts = await seed(db, auth, process.env.GCLOUD_PROJECT);
  clock = { now: Date.now() };
  handlers = loadHandlers(db, { Timestamp, FieldValue }, clock, [], { auth }).handlers;
  const permissions = createPermissions({ db }), access = createStudioAccess({ db, auth, permissions });
  queue = createQueue({ db, Timestamp, access, now: () => clock.now });
  migration = createMigration({ db, Timestamp, queue, now: () => clock.now });
  relay = createRelayV2({ db, Timestamp, auth, permissions, queue, migration, now: () => clock.now });
});
after(async () => { await db.terminate(); await deleteApp(app); });
async function http(name, body, user = accounts[0]) {
  const result = {};
  const response = { set() { return this; }, status(v) { result.status = v; return this; }, json(v) { result.body = v; return this; } };
  await handlers[name]({ method: 'POST', body, get: () => 'Bearer ' + user.idToken }, response);
  return result;
}
async function action(operation, fields = {}, user = accounts[0], expected = 200) {
  const result = await http('studioBroadcastAction', { contractVersion: 2, operation, requestId: randomUUID(), ...fields }, user);
  assert.equal(result.status, expected, JSON.stringify(result.body)); return result.body;
}
const binding = s => ({ sessionId: s.sessionId, authorityEpoch: s.authorityEpoch, targetBindingRevision: s.targetBindingRevision });
async function live(user = accounts[0]) {
  const state = await action('status', {}, user);
  const reserved = await action('acquire', { expectedRevision: state.revision }, user);
  return (await action('confirmConnection', { ...binding(reserved.broadcast), expectedRevision: reserved.broadcast.revision,
    connectionGeneration: randomUUID(), evidence: fresh() }, user)).broadcast;
}
test('Vorbereitete Wunschbox gilt atomar ab erster Freigabe und alte Clients behalten ihren Standard', async () => {
  assert.equal((await action('status')).supportsWishboxPreparation, true);
  for (const choice of [false, true, undefined]) {
    const status = await action('status');
    const reserved = (await action('acquire', { expectedRevision: status.revision })).broadcast;
    assert.equal((await db.doc('station/current').get()).data().wishboxOpen, false);
    const input = { contractVersion: 2, operation: 'confirmConnection', requestId: randomUUID(),
      ...binding(reserved), expectedRevision: reserved.revision, connectionGeneration: randomUUID(), evidence: fresh(),
      ...(choice === undefined ? {} : { wishboxOpen: choice }) };
    await action('confirmConnection', { ...input, wishboxOpen: 'false' }, accounts[0], 400);
    const first = await http('studioBroadcastAction', input); assert.equal(first.status, 200);
    assert.equal(first.body.broadcast.wishboxOpen, choice !== false);
    const station = (await db.doc('station/current').get()).data();
    assert.equal(station.onAir, true); assert.equal(station.wishboxOpen, choice !== false);
    const replay = await http('studioBroadcastAction', input);
    assert.deepEqual(replay.body, first.body, 'Antwortverlust verändert die bestätigte Auswahl nicht');
    const current = first.body.broadcast;
    await action('end', { ...binding(current), expectedRevision: current.revision });
  }
});
test('Reservierung über83 Sekunden, idempotente Verlängerung, Ablauf und ausdrückliche Fremdübernahme', async () => {
  let s = (await action('acquire', { expectedRevision: 0 })).broadcast;
  const request = { contractVersion: 2, operation: 'renewReservation', requestId: randomUUID(), ...binding(s) };
  clock.now += 10000;
  const first = await http('studioBroadcastAction', request); assert.equal(first.status, 200);
  clock.now += 10000;
  const repeat = await http('studioBroadcastAction', request); assert.equal(repeat.body.broadcast.validUntil, first.body.broadcast.validUntil);
  for (let i = 0; i < 7; i++) { clock.now += 10000; s = (await action('renewReservation', binding(s))).broadcast; }
  assert.equal(s.revision, 1); assert.equal((await db.doc('station/current').get()).data().onAir, false);
  clock.now += 45001;
  await action('renewReservation', binding(s), accounts[0], 409);
  const other = await action('status', {}, accounts[1]);
  assert.equal(other.revision, 1); assert.equal(other.broadcast.sessionId, undefined);
  const next = await action('acquire', { expectedRevision: other.revision }, accounts[1]);
  assert.notEqual(next.broadcast.authorityEpoch, s.authorityEpoch);
  await action('confirmConnection', { ...binding(s), expectedRevision: next.broadcast.revision,
    connectionGeneration: randomUUID(), evidence: fresh() }, accounts[0], 409);
});
test('Bestätigte Verbindung, Unterbrechung, neue Generation und keine doppelte Startmeldung', async () => {
  let s = await live();
  await action('renewReservation', binding(s), accounts[0], 409);
  s = (await action('setWishbox', { ...binding(s), expectedRevision: s.revision, open: false })).broadcast;
  s = (await action('suspend', { ...binding(s), expectedRevision: s.revision, connectionGeneration: s.connectionGeneration })).broadcast;
  assert.equal(s.state, 'interrupted'); assert.equal((await db.doc('station/current').get()).data().onAir, false);
  const oldGeneration = s.connectionGeneration;
  await action('confirmConnection', { ...binding(s), expectedRevision: s.revision, connectionGeneration: oldGeneration,
    evidence: { ...fresh(), confirmationSeq: 2, pcmFrames: 96000, sourceAudioBytes: 8000 } }, accounts[0], 409);
  s = (await action('confirmConnection', { ...binding(s), expectedRevision: s.revision,
    connectionGeneration: randomUUID(), evidence: fresh() })).broadcast;
  assert.equal(s.wishboxOpen, false); assert.equal((await db.collection('studioBroadcastEvents').get()).size, 1);
  const heartbeat = { ...binding(s), connectionGeneration: s.connectionGeneration, evidence: { ...fresh(), confirmationSeq: 2, pcmFrames: 96000, sourceAudioBytes: 8000 } };
  const renewed = await action('heartbeat', heartbeat);
  await action('heartbeat', heartbeat, accounts[0], 409);
  assert.equal(renewed.broadcast.revision, s.revision);
  clock.now = renewed.broadcast.validUntil;
  await assert.rejects(queue.submit({ uid: 'listener', submissionId: 'late', text: 'Spät – Lied', origin: 'web' }), { code: 'closed' });
});
test('Übergabe trennt private Kennungen, Kandidatenthema und Verantwortungswechsel vor Intro', async () => {
  let s = await live();
  s = (await action('handoverOffer', { ...binding(s), expectedRevision: s.revision, toUid: accounts[1].uid })).broadcast;
  let offer = await action('status', {}, accounts[1]);
  assert.equal(offer.broadcast.sessionId, undefined); assert.equal(offer.broadcast.authorityEpoch, undefined);
  const accepted = await action('handoverAccept', { handoverId: offer.broadcast.handover.id, expectedRevision: offer.revision, topic: 'Neue Sendung' }, accounts[1]);
  let candidate = accepted.candidate;
  const source = await action('status'); assert.equal(source.candidate, null); assert.equal(source.broadcast.handover.target, undefined);
  const changed = await action('setTopic', { ...binding(candidate), expectedRevision: accepted.broadcast.revision, topic: 'Eigenes Zielthema' }, accounts[1]);
  assert.notEqual(changed.broadcast.topic, 'Eigenes Zielthema');
  const ready = await action('handoverReady', { ...binding(candidate), handoverId: offer.broadcast.handover.id,
    expectedRevision: changed.broadcast.revision, connectionGeneration: randomUUID(), evidence: fresh() }, accounts[1]);
  candidate = ready.candidate; s = (await action('status')).broadcast;
  const sourceUntil = s.validUntil;
  await action('heartbeat', { ...binding(candidate), connectionGeneration: candidate.connectionGeneration,
    evidence: { ...fresh(), confirmationSeq: 2, pcmFrames: 96000, sourceAudioBytes: 8000 } }, accounts[1]);
  assert.equal((await action('status')).broadcast.validUntil, sourceUntil);
  s = (await action('handoverOutro', { ...binding(s), handoverId: s.handover.id, expectedRevision: s.revision })).broadcast;
  s = (await action('handoverDisconnected', { ...binding(s), handoverId: s.handover.id, expectedRevision: s.revision })).broadcast;
  const transferred = await action('handoverTransfer', { ...binding(candidate), handoverId: s.handover.id, expectedRevision: s.revision,
    connectionGeneration: candidate.connectionGeneration, evidence: { ...fresh(), confirmationSeq: 3, pcmFrames: 144000, sourceAudioBytes: 12000 }, wishboxOpen: false }, accounts[1]);
  assert.equal(transferred.introAllowed, true); assert.equal(transferred.broadcast.topic, 'Eigenes Zielthema');
  assert.equal((await db.doc('station/current').get()).data().moderatorNick, accounts[1].nick);
  assert.equal(transferred.broadcast.wishboxOpen, false);
  assert.equal((await db.doc('station/current').get()).data().wishboxOpen, false, 'auch die erste Übergabeprojektion bleibt geschlossen');
  await action('heartbeat', { ...binding(s), connectionGeneration: s.connectionGeneration, evidence: fresh() }, accounts[0], 409);
  const events = (await db.collection('studioBroadcastEvents').get()).docs.map(x => x.data().type);
  assert.deepEqual(events.sort(), ['handover', 'start']);
});
test('Angebot ohne Kandidatenlease ablehnen und aktuelle Kontosperre bei Queueannahme prüfen', async () => {
  let s = await live();
  s = (await action('handoverOffer', { ...binding(s), expectedRevision: s.revision, toUid: accounts[1].uid })).broadcast;
  const cancelled = await action('handoverCancel', { handoverId: s.handover.id, expectedRevision: s.revision }, accounts[1]);
  assert.equal(cancelled.broadcast.handover.phase, 'cancelled');
  await auth.updateUser(accounts[0].uid, { disabled: true });
  await assert.rejects(queue.submit({ uid: 'listener', submissionId: 'blocked', text: 'Prüfband – Titel', origin: 'web' }), { code: 'permission_denied' });
  await auth.updateUser(accounts[0].uid, { disabled: false });
});
test('Bestehender Inhaber-PATCH genügt als neue Zielfreigabe; DJs ändern nur übrige Zugangsdaten', async () => {
  const ref = db.doc(`users/${accounts[0].uid}/profiles/account/djAccess/server`), initial = await ref.get();
  const base = `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/${process.env.GCLOUD_PROJECT}/databases/(default)/documents/${ref.path}`;
  async function patch(user, fields) {
    return fetch(base + '?' + Object.keys(fields).map(k => 'updateMask.fieldPaths=' + k).join('&'), {
      method: 'PATCH', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + user.idToken }, body: JSON.stringify({ fields }) });
  }
  assert.equal((await patch(accounts[0], { host: { stringValue: 'unapproved.example.invalid' } })).status, 403);
  assert.equal((await patch(accounts[0], { password: { stringValue: 'changed-synthetic-password' } })).status, 200);
  assert.equal((await patch(accounts[3], { host: { stringValue: 'approved.example.invalid' }, port: { integerValue: '19991' },
    moderatorId: { stringValue: '42' }, mountpoint: { stringValue: '/dj42' } })).status, 200);
  const changed = await ref.get(); assert.notEqual(C.targetVersion(changed), C.targetVersion(initial));
  const reservation = await action('acquire', { expectedRevision: 0 });
  assert.equal(reservation.broadcast.targetBindingRevision, C.targetVersion(changed));
  await action('end', { ...binding(reservation.broadcast), expectedRevision: reservation.broadcast.revision });
  assert.equal((await db.collection('studioBroadcastEvents').get()).size, 0);
});
test('260 Unicodewünsche ohne native Abkühlfrist, drei Aktionen und absolute Folgeplätze', async () => {
  const s = await live(), ownerKey = 'a'.repeat(64), text = 'Ü🎵'.repeat(90);
  for (let i = 0; i < 260; i++) {
    const result = await queue.submit({ submissionId: 'knuddels:large-' + i, ownerKey, text, displayName: 'Prüfhörer', origin: 'knuddels' });
    assert.equal(result.position, i + 1);
  }
  assert.ok(Buffer.byteLength(text.repeat(260), 'utf8') > 100000);
  let w = (await db.doc('liveStudioWishes/' + C.hash('knuddels:large-0')).get()).data();
  const act = async actionName => {
    const result = await queue.action(accounts[0].uid, { contractVersion: 2, operation: 'submit', requestId: randomUUID(),
      ...binding(s), submissionId: w.submissionId, expectedWishRevision: w.wishRevision, action: actionName });
    w = (await db.doc('liveStudioWishes/' + C.hash(w.submissionId)).get()).data(); return result;
  };
  await act('accept'); await act('prepare'); assert.equal(w.received, true); assert.equal(w.state, 'preparing');
  await act('done');
  assert.equal((await queue.ownStatus('knuddels:large-259', { ownerKey })).position, 259);
  w = (await db.doc('liveStudioWishes/' + C.hash('knuddels:large-1')).get()).data(); await act('done');
  assert.equal((await queue.ownStatus('knuddels:large-259', { ownerKey })).position, 258);
  let cursor = null, total = 0;
  do { const page = await queue.page(accounts[0].uid, { cursor }); total += page.items.length; assert.equal(page.items.at(-1).position, total); cursor = page.nextCursor; } while (cursor);
  assert.equal(total, 258);
  await assert.rejects(queue.ownStatus('knuddels:large-259', { ownerKey: 'b'.repeat(64) }), { code: 'permission_denied' });
});
test('Signierter Formulartransport, individuelle Quittungen, stabile Seiten und permanente Löschsperre', async () => {
  await live(); const ownerKey = 'c'.repeat(64);
  const input = { contractVersion: 2, transportId: 'synthetic-native', requestId: randomUUID(),
    wishSubmissions: [{ submissionId: 'knuddels:transport', ownerKey, text: 'ÄÖÜ + 🎵 – Lied', displayName: 'Prüfhörer' }],
    ownWishQueries: [], ownerDeletions: [], eventCursor: null, nickAccessCursor: null };
  const signed = signedRequest(input, clock.now), encoded = new URLSearchParams(signed.body).toString();
  const response = {}; await handlers.publishKnuddelsState({ method: 'POST', rawBody: Buffer.from(encoded),
    get: key => key.toLowerCase() === 'content-type' ? 'application/x-www-form-urlencoded' : undefined },
  { set() { return this; }, status(n) { response.status = n; return this; }, json(x) { response.body = x; return this; } });
  assert.equal(response.status, 200, JSON.stringify(response.body)); assert.equal(response.body.wishReceipts[0].accepted, true);
  assert.equal(response.body.data, undefined); assert.equal(response.body.station.sessionId, undefined);
  const protocol = async () => (await db.doc(C.PROTOCOL).get()).data();
  const sizes = async () => Promise.all(['studioCursors', 'studioCursorPages', 'studioRelayReplies'].map(async name => (await db.collection(name).get()).size));
  // Leerlauf: derselbe Cursor, kein gespeicherter Beleg und keine Cursorseite je Abfrage.
  const before = await sizes(), idle = response.body.eventCursor;
  for (let i = 0; i < 5; i++) {
    assert.deepEqual(await relay.events(idle, await protocol()), { broadcastEvents: [], eventCursor: idle });
    const poll = await relay.handle({ ...input, requestId: randomUUID(), wishSubmissions: [], eventCursor: idle });
    assert.equal(poll.eventCursor, idle); assert.equal(poll.cursorReset, undefined);
  }
  assert.deepEqual(await sizes(), before, 'reine Abfragen hinterlassen keine Dokumente');
  // Aufträge behalten ihren Wiederholungsbeleg; abweichender Inhalt bleibt ein Konflikt.
  const same = await relay.handle(input);
  assert.deepEqual(same.wishReceipts, response.body.wishReceipts);
  await assert.rejects(relay.handle({ ...input, ownWishQueries: [{ submissionId: 'knuddels:transport', ownerKey }] }), { code: 'request_conflict' });
  // Ein Ereignis rückt den Cursor weiter; dieselbe Cursoranfrage liefert dieselbe Seite.
  const eventRef = db.doc('studioBroadcastEvents/9999999999999998');
  await eventRef.set({ eventSeq: 998, eventId: randomUUID(), type: 'end', createdAt: clock.now });
  const first = await relay.events(idle, await protocol());
  assert.equal(first.broadcastEvents.length, 1); assert.notEqual(first.eventCursor, idle);
  await db.doc('studioBroadcastEvents/9999999999999999').set({ eventSeq: 999, eventId: randomUUID(), type: 'end', createdAt: clock.now });
  assert.deepEqual(await relay.events(idle, await protocol()), first);
  const second = await relay.events(first.eventCursor, await protocol());
  assert.deepEqual(second.broadcastEvents.map(x => x.eventSeq), [999], 'kein Ereignis geht verloren');
  // Kurz vor Ablauf wird der Cursor ohne Reset und ohne Ereignisverlust erneuert.
  const started = clock.now, after = (await db.doc('studioCursors/' + second.eventCursor).get()).data();
  assert.equal(C.ms(after.expiresAt) - clock.now, 86400000);
  clock.now = started + 13 * 3600000;
  const renewed = await relay.events(second.eventCursor, await protocol());
  assert.notEqual(renewed.eventCursor, second.eventCursor); assert.equal(renewed.cursorReset, undefined);
  assert.equal((await db.doc('studioCursors/' + renewed.eventCursor).get()).data().after, 999);
  clock.now = started;
  const deleted = await relay.erase(ownerKey, randomUUID()); assert.equal(deleted.applied, true);
  await assert.rejects(queue.submit({ ...input.wishSubmissions[0], origin: 'knuddels' }), { code: 'owner_deleted' });
  const replay = await http('publishKnuddelsState', signed.body); // Ungültiger Bearer darf Signatur nicht ersetzen.
  assert.equal(replay.status, 401);
});
test('Paginierter Originalimport erhält unbekannte Herkunft, Texte, Aliasse und Belege bis zum lokalen Cutover', async () => {
  await db.doc(C.PROTOCOL).set({ authority: 'legacy', frozen: false });
  const bindings = await Promise.all(accounts.map(async a => ({ uid: a.uid,
    targetBindingRevision: C.targetVersion(await db.doc(`users/${a.uid}/profiles/account/djAccess/server`).get()) })));
  const chunk = { contractVersion: 2, migrationId: 'synthetic-import', sourceNamespace: 'synthetic-native', sourceRevision: 'original-1',
    chunkIndex: 0, finalChunk: true, wishes: [{ submissionId: 'knuddels:original', ownerKey: 'd'.repeat(64), origin: null,
      text: '  Original\nÜ🎵  ', displayName: null, state: 'queued', position: 1, received: true, arrivalSequence: 1, wishRevision: 7 }],
    aliases: [{ alias: 'original-alias', submissionId: 'knuddels:original' }],
    receipts: [{ kind: 'delivery', id: 'native-original', submissionId: 'knuddels:original', digest: 'e'.repeat(64), result: { applied: true } }], approvedTargetBindings: bindings };
  const first = await migration.importChunk(chunk); assert.deepEqual(await migration.importChunk(chunk), first);
  await assert.rejects(migration.importChunk({ ...chunk, sourceRevision: 'different' }), { code: 'request_conflict' });
  await migration.freeze(chunk.migrationId); await migration.stagePending(chunk.migrationId); await migration.install(chunk.migrationId); await migration.install(chunk.migrationId);
  const proof = await migration.verify(chunk.migrationId); assert.equal(proof.active, 1);
  const activated = await migration.activate(chunk.migrationId); assert.equal(activated.active, true);
  const wish = (await db.doc('liveStudioWishes/' + C.hash('knuddels:original')).get()).data();
  assert.equal(wish.text, chunk.wishes[0].text); assert.equal(wish.origin, null); assert.equal(wish.received, true);
  assert.equal((await db.collection('studioImportedReceipts').get()).size, 1);
  const legacy = signedRequest({ station: { wishboxOpen: true, onAir: true, moderatorNick: 'Alt', topic: 'Alt', updatedAt: clock.now }, wishUpdates: [] }, clock.now);
  const response = {}; await handlers.publishKnuddelsState(legacy, { set() { return this; }, status(n) { response.status = n; return this; }, json(x) { response.body = x; return this; } });
  assert.equal(response.status, 409); assert.equal(response.body.error, 'legacy_writer_disabled');
});
test('Migrationsvorbereitung, Leserechtegrenzen, alte Aktionsbelege und terminale Frist mit echten Emulatoren', async () => {
  const s = await live(), sourceTime = clock.now, ownerKey = 'f'.repeat(64);
  await queue.submit({ submissionId: 'knuddels:expiry', ownerKey, text: 'Prüfband – Ablauf', origin: 'knuddels' });
  assert.equal((await queue.page(accounts[0].uid, { cursor: null })).items.length, 1);
  await assert.rejects(queue.page(accounts[1].uid, { cursor: null }), { code: 'permission_denied' });
  const offered = await action('handoverOffer', { ...binding(s), expectedRevision: s.revision, toUid: accounts[1].uid });
  await assert.rejects(queue.page(accounts[1].uid, { cursor: null }), { code: 'permission_denied' });
  const accepted = await action('handoverAccept', { handoverId: offered.broadcast.handover.id, expectedRevision: offered.broadcast.revision, topic: '' }, accounts[1]);
  await action('handoverReady', { ...binding(accepted.candidate), handoverId: offered.broadcast.handover.id,
    expectedRevision: accepted.broadcast.revision, connectionGeneration: randomUUID(), evidence: fresh() }, accounts[1]);
  await assert.rejects(queue.page(accounts[1].uid, { cursor: null }), { code: 'permission_denied' });
  await db.doc('accountPermissions/' + accounts[0].uid).set({ enabled: false }, { merge: true });
  await assert.rejects(queue.page(accounts[0].uid, { cursor: null }), { code: 'permission_denied' });
  await db.doc('accountPermissions/' + accounts[0].uid).set({ enabled: true }, { merge: true });
  clock.now = s.validUntil;
  await assert.rejects(queue.page(accounts[0].uid, { cursor: null }), { code: 'permission_denied' });
  clock.now = sourceTime;
  await queue.action(accounts[0].uid, { contractVersion: 2, operation: 'submit', ...binding(s), requestId: randomUUID(),
    submissionId: 'knuddels:expiry', expectedWishRevision: 1, action: 'done' });
  assert.equal((await queue.ownStatus('knuddels:expiry', { ownerKey })).state, 'done');
  const expires = (await db.doc('wishOwners/knuddels:expiry').get()).data().expiresAt.toMillis();
  clock.now = expires + 1;
  assert.deepEqual(await queue.ownStatus('knuddels:expiry', { ownerKey }), {
    submissionId: 'knuddels:expiry', state: 'discarded', position: null, wishRevision: 2, text: null });
  assert.equal((await db.doc('studioWishReplay/' + C.hash('knuddels:expiry')).get()).exists, true);
  const fixture = require('../../../../firebase/test-support/studio-v2-legacy-action.json');
  await require('../../../studio-v2-legacy-receipt.cjs').installLegacyReceiptFixture(db, Timestamp, queue, fixture);
  const old = await queue.status(accounts[0].uid, [fixture.requestId]);
  assert.equal(old.commands[0].state, 'applied'); assert.equal(old.commands[0].projectionReady, true);
  assert.equal(old.commands[0].submissionId, fixture.submissionId);
  await db.doc(C.PROTOCOL).set({ authority: 'legacy', frozen: false, protocolEpoch: 'legacy' });
  await db.doc('studioMigrationBridge/current').set({ migrationId: 'synthetic-migration', sourceNamespace: 'synthetic-native', phase: 'importing' });
  const input = { contractVersion: 2, transportId: 'synthetic-native', requestId: randomUUID(), wishSubmissions: [], ownWishQueries: [], ownerDeletions: [], eventCursor: null, nickAccessCursor: null };
  const preparation = await relay.handle(input);
  assert.equal(preparation.migrationPreparation.phase, 'importing');
  assert.equal((await db.doc(C.PROTOCOL).get()).data().frozen, false);
  assert.equal((await db.collection('studioMigrations').get()).empty, true, 'Statuslesen startet keinen Export');
  const chunk = require('../../../../firebase/test-support/studio-v2.json').import;
  const sent = { ...input, requestId: randomUUID(), migrationChunk: chunk, eventCursor: 'invalid', nickAccessCursor: 'invalid' };
  const receipt = (await relay.handle(sent)).migrationReceipt;
  assert.equal(receipt.accepted, true); assert.equal(receipt.digest, C.digest(chunk)); assert.equal(receipt.sourceRevision, chunk.sourceRevision);
  assert.deepEqual((await relay.handle({ ...sent, requestId: randomUUID() })).migrationReceipt, receipt);
  const deletionId = randomUUID(); assert.equal((await relay.erase(chunk.wishes[0].ownerKey, deletionId)).applied, true);
  await relay.handle({ ...sent, requestId: randomUUID() });
  const staged = (await db.collection('studioImportWishes').where('migrationId', '==', chunk.migrationId).get()).docs[0].data();
  assert.equal(staged.erased, true); assert.equal(staged.text, undefined); assert.equal(staged.ownerKey, undefined);
  const roster = await relay.roster(null, (await db.doc(C.PROTOCOL).get()).data());
  assert.match(roster.revision, /^[a-f0-9]{64}$/); assert.equal(roster.validUntil - roster.snapshotAt, 45000);
  require('node:fs').writeFileSync(path.join(process.env.STUDIO_V2_FIXTURE_DIR ?? require('node:os').tmpdir(), 'roster-response.json'), JSON.stringify(roster, null, 2));
});
test('Verantwortung bleibt bei langer Vorbereitung erneuerbar und alte Verbindungsgeneration bleibt gesperrt', async () => {
  let s = await live();
  const firstGeneration = s.connectionGeneration;
  s = (await action('handoverOffer', { ...binding(s), expectedRevision: s.revision, toUid: accounts[1].uid })).broadcast;
  const accepted = await action('handoverAccept', { handoverId: s.handover.id, expectedRevision: s.revision, topic: 'Lange Vorbereitung' }, accounts[1]);
  const candidate = accepted.candidate;
  for (let n = 2; n <= 26; n++) {
    clock.now += 30000;
    await action('heartbeat', { ...binding(s), connectionGeneration: firstGeneration,
      evidence: { confirmationSeq: n, pcmFrames: n * 48000, sourceAudioBytes: n * 4000, progressAgeMs: 0 } });
    await action('renewReservation', binding(candidate), accounts[1]);
  }
  const latest = await action('status');
  const ready = await action('handoverReady', { ...binding(candidate), handoverId: latest.broadcast.handover.id,
    expectedRevision: latest.revision, connectionGeneration: randomUUID(), evidence: fresh() }, accounts[1]);
  assert.equal(ready.candidate.state, 'live');
  s = (await action('confirmConnection', { ...binding(s), expectedRevision: ready.broadcast.revision,
    connectionGeneration: randomUUID(), evidence: fresh() })).broadcast;
  await action('confirmConnection', { ...binding(s), expectedRevision: s.revision,
    connectionGeneration: firstGeneration, evidence: { ...fresh(), confirmationSeq: 100, pcmFrames: 999999, sourceAudioBytes: 999999 } }, accounts[0], 409);
  assert.equal((await db.doc('studioConnectionGenerations/' + C.hash(s.sessionId + ':' + firstGeneration)).get()).exists, true);
  await db.doc(`wishSubmitLimits/${accounts[2].uid}`).set({ lastAcceptedAt: Timestamp.fromMillis(clock.now) });
  await assert.rejects(queue.submit({ uid: accounts[2].uid, submissionId: 'web-limit', text: 'Prüfband – Lied', origin: 'web' }), { code: 'rate_limited', retryAfterSeconds: 30 });
});
test('Pendingoriginale aus Firebase werden ohne native Zustellung vollständig und idempotent übernommen', async () => {
  await db.doc(C.PROTOCOL).set({ authority: 'legacy', frozen: false });
  const original = require('../../../../firebase/test-support/studio-v2.json').import;
  const chunk = { ...original, migrationId: 'pending-originals', approvedTargetBindings: [] };
  await migration.importChunk(chunk);
  const bindings = await Promise.all(accounts.map(async a => ({ uid: a.uid,
    targetBindingRevision: C.targetVersion(await db.doc(`users/${a.uid}/profiles/account/djAccess/server`).get()) })));
  await migration.reviewTargets(chunk.migrationId, bindings);
  for (const [id, deadline] of [['central-pending', clock.now + 180000], ['central-expired', clock.now - 1]]) {
    const time = Timestamp.fromMillis(clock.now - 1000), text = id === 'central-pending' ? 'Noch – Offen' : 'Zu spät';
    const owner = { uid: accounts[2].uid, state: 'pending', wishText: text, createdAt: time,
      submissionDigest: C.digest({ text, displayName: null }), deliveryDeadlineAt: Timestamp.fromMillis(deadline) };
    await db.doc('wishOwners/' + id).set(owner);
    await db.doc('pendingWishes/' + id).set({ uid: owner.uid, text, displayName: null, state: 'pending', createdAt: time,
      deliveryDeadlineAt: owner.deliveryDeadlineAt });
    await db.doc(`users/${owner.uid}/wishStatuses/${id}`).set({ state: 'pending', createdAt: time, deliveryDeadlineAt: owner.deliveryDeadlineAt });
  }
  await migration.freeze(chunk.migrationId); await migration.stagePending(chunk.migrationId); await migration.stagePending(chunk.migrationId);
  await migration.install(chunk.migrationId); await migration.install(chunk.migrationId);
  const checked = await migration.verify(chunk.migrationId); assert.equal(checked.count, 3); assert.equal(checked.active, 2);
  await migration.activate(chunk.migrationId);
  assert.equal((await db.collection('pendingWishes').get()).empty, true);
  const received = await queue.ownStatus('central-pending', { uid: accounts[2].uid });
  assert.equal(received.state, 'queued'); assert.equal(received.position, 2);
  const expired = await queue.ownStatus('central-expired', { uid: accounts[2].uid });
  assert.equal(expired.state, 'discarded'); assert.equal(expired.position, null);
});
test('Relayrechte und öffentliche Leser prüfen auch bei wiederholtem Paket Konto, Nick und Ziel frisch', async () => {
  await live();
  const input = { contractVersion: 2, transportId: 'synthetic-native', requestId: randomUUID(), wishSubmissions: [],
    ownWishQueries: [], ownerDeletions: [], eventCursor: null, nickAccessCursor: null };
  assert.equal((await relay.handle(input)).station.onAir, true);
  async function closed() {
    const repeated = await relay.handle(input);
    assert.equal(repeated.station.onAir, false); assert.equal(repeated.station.wishboxOpen, false);
    assert.equal(repeated.station.moderatorNick, null); assert.equal(repeated.station.topic, null);
    const publicStatus = await handlers.getWishboxStatus({ data: {} }); assert.equal(publicStatus.onAir, false);
    const response = {};
    await handlers.getPublicStationState({ method: 'GET' }, { set() { return this; }, status(x) { response.status = x; return this; }, json(x) { response.body = x; return this; } });
    assert.equal(response.status, 200); assert.equal(response.body.broadcastState, 'unknown');
  }
  await auth.updateUser(accounts[0].uid, { disabled: true }); await closed();
  await auth.updateUser(accounts[0].uid, { disabled: false });
  await db.doc('accountPermissions/' + accounts[0].uid).set({ enabled: false }, { merge: true }); await closed();
  await db.doc('accountPermissions/' + accounts[0].uid).set({ enabled: true }, { merge: true });
  const link = db.doc('djKnuddelsLinks/' + accounts[0].uid), old = (await link.get()).data();
  await link.set({ ...old, revision: 'changed-link' }); await closed(); await link.set(old);
  await db.doc(`users/${accounts[0].uid}/profiles/account/djAccess/server`).set({ host: 'new-synthetic.example.invalid' }, { merge: true }); await closed();
  assert.equal((await db.collection('studioBroadcastEvents').get()).size, 1, 'Kein Endeereignis aus Rechteverlust');
});
test('Legacyterminal ohne Textdigest quittiert nur den bewiesenen Owner und nimmt keinen neuen Text an', async () => {
  await db.doc(C.PROTOCOL).set({ authority: 'legacy', frozen: false });
  const ownerKey = 'b'.repeat(64), submissionId = 'knuddels:old-terminal';
  const input = { contractVersion: 2, migrationId: 'terminal-original', sourceNamespace: 'synthetic-native', sourceRevision: 'terminal-1',
    chunkIndex: 0, finalChunk: true, wishes: [], aliases: [{ alias: 'old-client-id', submissionId }], approvedTargetBindings: [],
    receipts: [{ kind: 'replay', id: 'old-replay', submissionId, digest: null,
      result: { state: 'done', outcome: 'done', localId: 'old-local', ownerKey, textDigest: null } }] };
  await migration.importChunk(input); await migration.importChunk(input);
  await db.doc(C.PROTOCOL).set({ authority: 'studio', protocolEpoch: 'synthetic-cutover-v2', targetReviewComplete: true });
  const reply = await queue.submit({ submissionId, ownerKey, text: 'Dieser Text wird nicht neu gespeichert', origin: 'knuddels' });
  assert.equal(reply.accepted, true); assert.equal(reply.state, 'done');
  assert.equal((await db.doc('liveStudioWishes/' + C.hash(submissionId)).get()).exists, false);
  await assert.rejects(queue.submit({ submissionId, ownerKey: 'c'.repeat(64), text: 'Fremder Text', origin: 'knuddels' }), { code: 'request_conflict' });
  assert.equal((await relay.erase(ownerKey, randomUUID())).applied, true);
  await assert.rejects(queue.submit({ submissionId, ownerKey, text: 'Alter Text', origin: 'knuddels' }), { code: 'owner_deleted' });
});
test('Loeschvorrang bleibt bei fehlerhaftem Import quittiert und eigene Statusfehler bleiben neutral', async () => {
  await live(); const ownerKey = 'c'.repeat(64), submissionId = 'knuddels:delete-before-import';
  await queue.submit({ submissionId, ownerKey, text: 'Prüfband – Löschen', origin: 'knuddels' });
  await db.doc('studioMigrationBridge/current').set({ migrationId: 'bad-import', sourceNamespace: 'synthetic-native', phase: 'importing' });
  const deletionId = randomUUID(), input = { contractVersion: 2, transportId: 'synthetic-native', requestId: randomUUID(),
    wishSubmissions: [], ownerDeletions: [{ ownerKey, requestId: deletionId }], ownWishQueries: [{ ownerKey, submissionId }],
    migrationChunk: { contractVersion: 2, migrationId: 'bad-import', sourceNamespace: 'synthetic-native', sourceRevision: 'bad', chunkIndex: 0,
      finalChunk: true, wishes: null, aliases: [], receipts: [], approvedTargetBindings: [] }, eventCursor: null, nickAccessCursor: null };
  const signed = signedRequest(input, clock.now), response = {};
  await handlers.publishKnuddelsState(signed, { set() { return this; }, status(n) { response.status = n; return this; }, json(x) { response.body = x; return this; } });
  assert.equal(response.status, 200); assert.equal(response.body.accepted, true);
  assert.deepEqual(response.body.deletionReceipts, [{ requestId: deletionId, applied: true }]);
  assert.equal(response.body.migrationReceipt.accepted, false); assert.equal(response.body.migrationReceipt.error, 'invalid_request');
  assert.deepEqual(response.body.ownWishStatuses, [{ submissionId, state: null, position: null, error: 'owner_deleted' }]);
  assert.equal((await db.doc('studioDeletedOwners/' + ownerKey).get()).exists, true);
  await assert.rejects(queue.submit({ submissionId, ownerKey, text: 'Alter Text', origin: 'knuddels' }), { code: 'owner_deleted' });
});
