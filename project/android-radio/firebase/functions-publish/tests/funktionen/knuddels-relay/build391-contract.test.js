const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { fixture, NOW, projection, signedRequest } = require('../../../../test-support/relay-fixture.cjs');
const key = value => createHash('sha256').update(value).digest('hex');
const nativeId = 'knuddels:namensraum_Build391-17';
const location = id => 'liveStudioWishes/' + key(id);
function native(time, updates) { return { ...projection(time), wishMetadataVersion: 1, studioWishUpdates: updates }; }
const first = { submissionId: nativeId, state: 'queued', position: 1, text: 'A-ha – Take on Me',
  origin: 'knuddels', displayName: 'Prüfnick' };

test('Build 391: HTTP 200 quittiert die tatsächliche dauerhafte native Projektion, nicht nur den Senderstatus', async () => {
  const f = fixture();
  const response = await f.call(signedRequest(native(NOW, [first])));
  assert.equal(response.statusCode, 200); assert.equal(response.body.accepted, true);
  const wish = f.docs.get(location(nativeId));
  assert.equal(wish.submissionId, nativeId); assert.equal(wish.text, first.text);
  assert.equal(wish.displayName, first.displayName); assert.equal(wish.origin, 'knuddels');
  assert.deepEqual(response.body.wishes, [], 'native Projektion wird nicht als neuer externer Wunsch zurückgespiegelt');
  assert.ok(f.docs.has('liveStudioWishEvents/' + key(String(NOW))));
});
test('Build 391: Projektionsfehler quittiert keine Annahme; dauerhafte Outbox ermöglicht sichere Wiederholung', async () => {
  const options = { failWishProjection: true }, f = fixture([], null, options);
  const request = signedRequest(native(NOW, [first]));
  const failed = await f.call(request);
  assert.equal(failed.statusCode, 503); assert.notEqual(failed.body.accepted, true);
  assert.equal(f.docs.get(`liveStudioWishOutbox/${NOW}`).state, 'pending');
  assert.equal(f.docs.has(location(nativeId)), false);
  options.failWishProjection = false;
  assert.equal((await f.call(request)).statusCode, 200);
  assert.equal(f.docs.get(location(nativeId)).text, first.text);
  const count = f.writes.length;
  assert.equal((await f.call(request)).statusCode, 200);
  assert.equal(f.writes.length, count, 'ein identischer erfolgreich übernommener POST schreibt nichts erneut');
});
test('Build 391: dieselbe native Version mit verändertem Inhalt wird nicht fälschlich quittiert', async () => {
  const f = fixture(); await f.call(signedRequest(native(NOW, [first])));
  const response = await f.call(signedRequest(native(NOW, [{ ...first, text: 'Anderer Text' }])));
  assert.equal(response.statusCode, 409);
  assert.equal(f.docs.get(location(nativeId)).text, first.text);
});
test('Build 391: drei Herkünfte bleiben in derselben Reihenfolge, mit Namen und ohne private Kennungen', async () => {
  const f = fixture();
  f.docs.set('station/current', { wishboxOpen: true, updatedAt: f.Timestamp.fromMillis(NOW - 1) });
  await f.submit('private-web-user', 'web-beispiel-1', 'Band – Webtitel', 'Webname', 'web');
  await f.submit('private-app-user', 'android-beispiel-1', 'Band – Apptitel', 'Appname', 'android');
  const payload = native(NOW + 1, [first]);
  payload.wishUpdates = [ { submissionId: 'web-beispiel-1', state: 'queued', position: 2 },
    { submissionId: 'android-beispiel-1', state: 'received', position: 3 } ];
  assert.equal((await f.call(signedRequest(payload))).statusCode, 200);
  const rows = [nativeId, 'web-beispiel-1', 'android-beispiel-1'].map(id => f.docs.get(location(id)));
  assert.deepEqual(rows.map(row => row.position), [1,2,3]);
  assert.deepEqual(rows.map(row => row.origin), ['knuddels','web','android']);
  assert.deepEqual(rows.map(row => row.displayName), ['Prüfnick','Webname','Appname']);
  assert.equal(JSON.stringify(rows).includes('private-web-user'), false);
});
test('Build 391: Teilupdates erhalten Namen; Endzustände entfernen aktive Daten und verhindern Wiederbelebung', async () => {
  const f = fixture(); await f.call(signedRequest(native(NOW, [first])));
  assert.equal((await f.call(signedRequest(native(NOW + 1, [{ submissionId: nativeId, state: 'preparing', position: 1 }])))).statusCode, 200);
  assert.equal(f.docs.get(location(nativeId)).displayName, 'Prüfnick');
  assert.equal((await f.call(signedRequest(native(NOW + 2, [{ submissionId: nativeId, state: 'done', position: null }])))).statusCode, 200);
  const ended = f.docs.get(location(nativeId));
  assert.equal(ended.active, false);
  for (const field of ['text','origin','displayName']) assert.equal(ended[field], undefined);
  assert.equal((await f.call(signedRequest(native(NOW + 1, [first])))).statusCode, 409);
  assert.equal(f.docs.get(location(nativeId)).active, false);
});
test('Build 391: gemischte Pakete mit 100 Einträgen sind vor Annahme vollständig projiziert', async () => {
  const f = fixture(), payload = native(NOW, Array.from({length:10}, (_, i) => ({ ...first,
    submissionId: 'knuddels:beispielraum-' + i, position: i + 1 })));
  payload.wishUpdates = Array.from({length:90}, (_, i) => ({ submissionId: 'external_' + i, state: 'queued', position: i + 11 }));
  const response = await f.call(signedRequest(payload));
  assert.equal(response.statusCode, 200);
  assert.equal([...f.docs.keys()].filter(path => path.startsWith('liveStudioWishes/')).length, 100);
  payload.station.updatedAt++;
  payload.wishUpdates.push({ submissionId: 'one-too-many', state: 'queued', position: 101 });
  assert.equal((await f.call(signedRequest(payload))).statusCode, 400);
});
