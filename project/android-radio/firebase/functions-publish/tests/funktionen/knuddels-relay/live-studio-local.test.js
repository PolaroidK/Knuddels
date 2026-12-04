const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createHash } = require('node:crypto');
const { NOW, fixture, signedRequest, projection } = require('../../../../test-support/relay-fixture.cjs');
const { parseEvent, nextWish, applyEvent } = require('../../../live-studio-wishes');
const key = id => createHash('sha256').update(id).digest('hex');
const wishPath = id => `liveStudioWishes/${key(id)}`;

test('Das zentrale Wunschschema erhält Namen und prüft Version, Kennungen und Grenzen', () => {
  const event = { schemaVersion: 1, eventId: 'schema-test', sourceUpdatedAt: NOW,
    wishUpdates: [{ submissionId: 'wish-1', state: 'queued', position: 2,
      text: 'Grüße – Über den Wolken', origin: 'web', displayName: 'Öffentlicher Name' }] };
  assert.deepEqual(parseEvent(Buffer.from(JSON.stringify(event))), event);
  for (const invalid of [{ ...event, schemaVersion: 2 }, { ...event, sourceUpdatedAt: 1.5 },
    { ...event, wishUpdates: [...event.wishUpdates, ...event.wishUpdates] },
    ...[{ position: 0 }, { text: 'x'.repeat(301) }, { origin: 'falsche-herkunft' },
      { displayName: 'x'.repeat(51) }].map(fields => ({ ...event, wishUpdates: [{ ...event.wishUpdates[0], ...fields }] }))])
    assert.throws(() => parseEvent(Buffer.from(JSON.stringify(invalid))), { status: 400 });
  const named = nextWish(null, event.wishUpdates[0], NOW);
  const playing = nextWish(named, { submissionId: 'wish-1', state: 'playing', position: 1 }, NOW + 1);
  assert.equal(playing.text, named.text);
  assert.equal(playing.displayName, named.displayName);
  const ended = nextWish(playing, { submissionId: 'wish-1', state: 'done', position: null }, NOW + 2);
  assert.equal(ended.active, false); assert.equal(ended.text, undefined);
  assert.equal(ended.displayName, undefined); assert.equal(ended.origin, undefined);
  assert.equal(nextWish(ended, event.wishUpdates[0], NOW), null);
  assert.throws(() => nextWish(playing, { ...event.wishUpdates[0], position: 5 }, NOW + 1), { status: 409 });
});

test('Die direkte Projektion wird erst nach dauerhaftem Transaktionsabschluss bestätigt', async () => {
  let commit, settled = false;
  const database = { doc: name => ({ name }), collection: name => ({ doc: id => ({ name, id }) }),
    runTransaction: async callback => {
      await callback({ get: async () => ({ exists: false, data: () => undefined }), getAll: async () => [{ data: () => undefined }], set() {}, create() {} });
      await new Promise(resolve => { commit = resolve; });
    } };
  const delivery = applyEvent(database, { schemaVersion: 1, eventId: 'delayed-commit', sourceUpdatedAt: NOW,
    wishUpdates: [{ submissionId: 'wish-1', state: 'queued', position: 1 }] }).then(() => { settled = true; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(settled, false);
  commit(); await delivery; assert.equal(settled, true);
});
async function deliver(f, id, outbox) {
  await f.handlers.forwardLiveStudioWishes({ params: { eventId: id }, data: {
    exists: true, data: () => outbox,
    ref: { update: async data => f.docs.set(`liveStudioWishOutbox/${id}`, { ...outbox, ...data }) },
  } });
}
async function queued(f, origin) {
  f.docs.set('wishOwners/wish_1', { uid: 'private-user', state: 'pending', wishText: 'a-ha - Take on Me',
    ...(origin ? { origin, wishDisplayName: 'Öffentlicher Name' } : {}) });
  const reply = await f.call(signedRequest(projection(NOW, [{ submissionId: 'wish_1', state: 'queued', position: 2 }])));
  assert.equal(reply.statusCode, 200);
  return f.docs.get(`liveStudioWishOutbox/${NOW}`);
}

test('Wunschquittung wird im gemeinsamen Projekt ohne Netz- oder OIDC-Aufruf dauerhaft geschrieben', async () => {
  const f = fixture(); // Jeder Netzwerkaufruf würde den Test sofort abbrechen.
  const outbox = await queued(f);
  await deliver(f, String(NOW), outbox);
  assert.equal(f.docs.get(wishPath('wish_1')).text, 'a-ha - Take on Me');
  assert.equal(f.docs.get(wishPath('wish_1')).position, 2);
  assert.equal(f.docs.get(`liveStudioWishOutbox/${NOW}`).state, 'delivered');
  assert.equal(f.docs.get('liveStudioWishSync/current').revision.length, 64);
  await deliver(f, String(NOW), outbox);
  assert.equal(f.docs.get(wishPath('wish_1')).state, 'queued');
});
for (const origin of ['web', 'android']) test(`${origin}: Name und Herkunft bleiben erhalten, private UID wird nicht übernommen`, async () => {
  const f = fixture(), outbox = await queued(f, origin);
  await deliver(f, String(NOW), outbox);
  const wish = f.docs.get(wishPath('wish_1'));
  assert.equal(wish.origin, origin);
  assert.equal(wish.displayName, 'Öffentlicher Name');
  assert.equal(JSON.stringify(wish).includes('private-user'), false);
  const stored = f.docs.get(`liveStudioWishOutbox/${NOW}`).wishUpdates[0];
  assert.equal(stored.text, undefined); assert.equal(stored.displayName, undefined);
});
test('Erledigen entfernt Text und Namen; verspätete Zustellung öffnet den Wunsch nicht erneut', async () => {
  const f = fixture(), active = await queued(f, 'web');
  await deliver(f, String(NOW), active);
  const terminal = { sourceUpdatedAt: NOW + 1, wishUpdates: [{ submissionId: 'wish_1', state: 'done', position: null }] };
  await deliver(f, 'done-event', terminal);
  const wish = f.docs.get(wishPath('wish_1'));
  assert.equal(wish.active, false); assert.equal(wish.text, undefined); assert.equal(wish.displayName, undefined);
  await deliver(f, 'late-event', { ...active, sourceUpdatedAt: NOW - 1 });
  assert.equal(f.docs.get(wishPath('wish_1')).state, 'done');
});
test('Bestätigte Knuddels-Reihenfolge ersetzt den vorläufigen Firebase-Eingang trotz abweichender Quelluhren', async () => {
  const f = fixture();
  f.docs.set(wishPath('wish_1'), { submissionId: 'wish_1', state: 'pending', position: null, text: 'Titel',
    active: true, sourceUpdatedAt: NOW + 1000, provisional: true });
  await deliver(f, 'real-queue', { sourceUpdatedAt: NOW, wishUpdates: [{ submissionId: 'wish_1', state: 'queued', position: 3 }] });
  assert.equal(f.docs.get(wishPath('wish_1')).position, 3);
  assert.equal(f.docs.get(wishPath('wish_1')).provisional, undefined);
});
test('Native Knuddels-Wünsche verwenden dieselbe Projektion und benötigen keinen wishOwner', async () => {
  const f = fixture(), payload = projection();
  payload.studioWishUpdates = [{ submissionId: 'knuddels:42', state: 'queued', position: 1,
    text: 'AHA - Take on Me', displayName: 'Knuddelsname' }];
  assert.equal((await f.call(signedRequest(payload))).statusCode, 200);
  await deliver(f, String(NOW), f.docs.get(`liveStudioWishOutbox/${NOW}`));
  const wish = f.docs.get(wishPath('knuddels:42'));
  assert.equal(wish.origin, 'knuddels'); assert.equal(wish.displayName, 'Knuddelsname');
  assert.equal(wish.text, 'AHA - Take on Me'); assert.equal(wish.position, 1);
});
test('Fehlerhafte native Ergänzungen werden vor jedem Schreibzugriff abgewiesen', async () => {
  const f = fixture(), payload = projection();
  payload.studioWishUpdates = [{ submissionId: 'fremde-externe-id', state: 'queued', position: 1 }];
  assert.equal((await f.call(signedRequest(payload))).statusCode, 400);
  assert.equal(f.writes.length, 0);
});

for (const origin of ['web', 'android']) test(`${origin}: Studio-Annahme ist sofort sichtbar, Knuddels-Quittung bleibt ausstehend`, async () => {
  const f = fixture();
  f.docs.set('station/current', { wishboxOpen: true, updatedAt: f.Timestamp.fromMillis(NOW - 1) });
  const receipt = await f.submit('private-user', 'from-client', 'Band - Titel', 'Öffentlicher Name', origin);
  assert.equal(receipt.state, 'pending'); assert.equal(receipt.position, null);
  const wish = f.docs.get(wishPath('from-client'));
  assert.equal(wish.origin, origin); assert.equal(wish.displayName, 'Öffentlicher Name');
  assert.equal(wish.provisional, true); assert.equal(wish.uid, undefined);
  const reply = await f.call(signedRequest(projection()));
  assert.deepEqual(Object.keys(reply.body.wishes[0]).sort(), ['displayName', 'submissionId', 'text'],
    'Unverändertes Knuddels erhält weiterhin exakt den bisherigen Vertrag.');
  const upgraded = { ...projection(NOW + 1), wishMetadataVersion: 1 };
  const metadataReply = await f.call(signedRequest(upgraded));
  assert.equal(metadataReply.body.wishes[0].origin, origin);
  assert.equal(metadataReply.body.wishes[0].displayName, 'Öffentlicher Name');
});
test('Zustellzeitablauf entfernt auch die vorläufige Studio-Anzeige', async () => {
  const f = fixture();
  f.docs.set('station/current', { wishboxOpen: true, updatedAt: f.Timestamp.fromMillis(NOW) });
  await f.submit('private-user', 'expired', 'Band - Titel', 'Öffentlicher Name', 'web');
  f.clock.now = NOW + 180001;
  const receipt = await f.submit('private-user', 'expired', 'Band - Titel', 'Öffentlicher Name', 'web');
  assert.equal(receipt.state, 'discarded');
  const outbox = f.docs.get('liveStudioWishOutbox/timeout-expired');
  await deliver(f, 'timeout-expired', outbox);
  const wish = f.docs.get(wishPath('expired'));
  assert.equal(wish.active, false); assert.equal(wish.displayName, undefined); assert.equal(wish.text, undefined);
  assert.equal(f.docs.get('wishOwners/expired').wishDisplayName, undefined);
});
test('Ein App-Client darf weder Knuddels-Herkunft noch native Wunschkennungen vortäuschen', async () => {
  const f = fixture();
  await assert.rejects(f.submit('user', 'external', 'Band - Titel', null, 'knuddels'), { code: 'invalid-argument' });
  await assert.rejects(f.submit('user', 'knuddels:42'), { code: 'invalid-argument' });
  assert.equal(f.writes.length, 0);
});

for (const platform of ['web', 'android']) test(`App Check erkennt auch ältere ${platform}-Clients ohne Herkunftsfeld`, async () => {
  const f = fixture();
  f.docs.set('station/current', { wishboxOpen: true, updatedAt: f.Timestamp.fromMillis(NOW) });
  await f.handlers.submitWish({ auth: { uid: 'private-user' }, app: { appId: `1:123456:${platform}:abcdef1234` },
    data: { submissionId: 'old-client', text: 'Band - Titel', displayName: 'Name' } });
  assert.equal(f.docs.get(wishPath('old-client')).origin, platform);
  await assert.rejects(f.handlers.submitWish({ auth: { uid: 'private-user' }, app: { appId: `1:123456:${platform}:abcdef1234` },
    data: { submissionId: 'wrong-client', text: 'Band - Titel', origin: platform === 'web' ? 'android' : 'web' } }), { code: 'invalid-argument' });
});
