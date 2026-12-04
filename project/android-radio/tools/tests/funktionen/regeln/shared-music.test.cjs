const assert = require('node:assert/strict');
const { before, after, test } = require('node:test');
const { createRequire } = require('node:module');
const path = require('node:path');
const requireAdmin = createRequire(path.resolve(__dirname, '../../../../firebase/functions-desktop/package.json'));
const { initializeApp, deleteApp } = requireAdmin('firebase-admin/app');
const { getFirestore, Timestamp } = requireAdmin('firebase-admin/firestore');
const { createSharedMusic } = require('../../../../firebase/functions-desktop/shared-music');
const { mp3TagHash, mp3AudioHash } = require('../../../../firebase/functions-desktop/shared-audio-identity');
const { storedEntry } = require('../../../../firebase/functions-desktop/shared-music-contract');
const { Readable } = require('node:stream');
const { empty } = require('../../../../firebase/functions/permissions');
const project = process.env.GCLOUD_PROJECT, bucket = project + '.appspot.com';
for (const host of [process.env.FIRESTORE_EMULATOR_HOST, process.env.FIREBASE_AUTH_EMULATOR_HOST, process.env.FIREBASE_STORAGE_EMULATOR_HOST])
  assert.match(host || '', /^(127\.0\.0\.1|localhost):\d+$/, 'Ausschließlich lokale Emulatoren');
assert.match(project || '', /^demo-/, 'Nur ein Demoprojekt der Emulatoren ist zulässig');
const app = initializeApp({ projectId: project }, 'shared-music-tests');
const db = getFirestore(app), users = new Map();
const storage = `http://${process.env.FIREBASE_STORAGE_EMULATOR_HOST}/v0/b/${bucket}/o`;
const documents = `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/${project}/databases/(default)/documents/`;
const hash = character => character.repeat(64);
async function user(name, permissions = {}, owner = false) {
  const response = await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=emulator-only`,
    { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }) });
  assert.equal(response.status, 200); const value = await response.json();
  const row = { uid: value.localId, token: value.idToken };
  await db.doc('accountPermissions/' + row.uid).set({ version: 1, revision: 1, enabled: true, ownerProtected: owner, permissions: { ...empty(), ...permissions } });
  users.set(name, row); return row;
}
function entry(id, character = 'a') {
  return { title: 'Synthetischer Titel', artist: 'Testgenerator', storageLocation: 'musicLibrary', downloadObject: `musikredaktion_downloads/${id}/${hash(character)}`,
    downloadSha256: hash(character), downloadSize: 4, downloadFileName: 'Test.mp3',
    audioMetadata: JSON.stringify({ Version: 1, AudioHash: hash('b'), FileHash: hash(character), FileSize: 4, Prefix: '', Suffix: '', Processing: null }) };
}
async function upload(id, character, token, bytes = Buffer.from('tone')) {
  const name = `musikredaktion_downloads/${id}/${hash(character)}`, boundary = 'music-test-boundary';
  const metadata = JSON.stringify({ name, contentType: 'audio/mpeg', metadata: { sha256: hash(character) } });
  return fetch(storage + '?name=' + encodeURIComponent(name), { method: 'POST', headers: { authorization: 'Bearer ' + token,
    'x-goog-upload-protocol': 'multipart', 'content-type': 'multipart/related; boundary=' + boundary },
    body: Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=utf-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: audio/mpeg\r\n\r\n`), bytes, Buffer.from(`\r\n--${boundary}--\r\n`)]) });
}
async function object(method, id, character, token) {
  return fetch(storage + '/' + encodeURIComponent(`musikredaktion_downloads/${id}/${hash(character)}`), { method, headers: { authorization: 'Bearer ' + token } });
}
async function storageSource(entry) {
  const response = await fetch(storage + '/' + encodeURIComponent(entry.downloadObject) + '?alt=media', { headers: { authorization: 'Bearer owner' } });
  assert.equal(response.status, 200); const bytes = Buffer.from(await response.arrayBuffer());
  return { bytes, size: bytes.length, read: async (start, count) => bytes.subarray(start, start + count), stream: (start, count) => Readable.from([bytes.subarray(start, start + count)]) };
}
const service = createSharedMusic({ db, Timestamp, resolveTagIdentity: async entry => mp3TagHash(await storageSource(entry)),
  resolveAudioIdentity: async entry => mp3AudioHash(await storageSource(entry)), verifyDownload: async entry => {
  const response = await fetch(storage + '/' + encodeURIComponent(entry.downloadObject), { headers: { authorization: 'Bearer owner' } });
  assert.equal(response.status, 200); const metadata = await response.json(); assert.equal(Number(metadata.size), entry.downloadSize);
  assert.equal(metadata.metadata.sha256, entry.downloadSha256);
} });
async function version(id) { return (await fetch(documents + 'musikredaktion_catalog/' + id, { headers: { authorization: 'Bearer owner' } })).json().then(value => value.updateTime); }
async function save(name, id, next, expected) { return service.handle(users.get(name), { operation: 'upsert', documentId: id, expectedUpdateTime: expected ?? null, entry: next }); }
const denied = action => assert.rejects(action, error => error.status === 403);

before(async () => {
  await user('reader'); await user('publisher', { musicPublish: true }); await user('metadata', { musicMetadataEdit: true }); await user('audio', { musicAudioEdit: true });
  await user('all', { musicPublish: true, musicMetadataEdit: true, musicAudioEdit: true });
  const owner = await user('alex', {}, true); await db.doc('permissionManagement/config').set({ version: 1, ownerUid: owner.uid });
  await user('paused', { musicPublish: true }); await db.doc('accountPermissions/' + users.get('paused').uid).update({ enabled: false });
  assert.equal((await upload('existing', 'a', 'owner')).status, 200);
  await db.doc('musikredaktion_catalog/existing').set({ ...entry('existing'), addedAt: Timestamp.fromMillis(100000), metadataAuthority: true });
});
after(async () => { await db.terminate(); await deleteApp(app); });

test('Jedes aktive Konto empfängt; direkte Katalogwrites und Rechtevergabe bleiben für alle Clients gesperrt', async () => {
  for (const [name, user] of users) {
    const expected = name === 'paused' ? 403 : 200;
    assert.equal((await fetch(documents + 'musikredaktion_catalog/existing', { headers: { authorization: 'Bearer ' + user.token } })).status, expected, name);
    assert.equal((await object('GET', 'existing', 'a', user.token)).status, expected, name);
    for (const method of ['PATCH', 'DELETE']) {
      const response = await fetch(documents + 'musikredaktion_catalog/existing', { method, headers: { authorization: 'Bearer ' + user.token, 'content-type': 'application/json' },
        ...(method === 'PATCH' ? { body: JSON.stringify({ fields: { removed: { booleanValue: true } } }) } : {}) });
      assert.equal(response.status, 403, name + '/' + method);
    }
  }
});
test('Storage trennt neue Bereitstellung, Audioersatz und Metadatenpflege; Hashpfade bleiben unveränderlich', async () => {
  for (const name of ['reader', 'metadata', 'audio', 'paused']) assert.equal((await upload('new-' + name, 'a', users.get(name).token)).status, 403, name);
  assert.equal((await upload('new-publisher', 'a', users.get('publisher').token)).status, 200);
  for (const name of ['reader', 'metadata', 'publisher', 'paused']) assert.equal((await upload('existing', 'c', users.get(name).token)).status, 403, name);
  assert.equal((await upload('existing', 'd', users.get('audio').token)).status, 200);
  assert.equal((await object('GET', 'existing', 'd', users.get('reader').token)).status, 403, 'Unveröffentlichte Fassung bleibt gesperrt');
  for (const name of ['audio', 'alex']) assert.equal((await upload('existing', 'a', users.get(name).token)).status, 403, 'Kein Überschreiben: ' + name);
  for (const name of ['reader', 'metadata', 'audio', 'publisher', 'all']) {
    assert.equal((await object('DELETE', 'existing', 'a', users.get(name).token)).status, 403);
    assert.equal((await object('DELETE', 'existing', 'd', users.get(name).token)).status, 403);
  }
});
test('Echte Firestoretransaktionen trennen Pflege von Audioersatz und erhalten konkurrierende Fassungen', async () => {
  const baseline = await version('existing'), next = { ...entry('existing'), title: 'Gemeinsam gepflegt' };
  await denied(() => save('publisher', 'existing', next, baseline)); await denied(() => save('audio', 'existing', next, baseline));
  assert.equal((await save('metadata', 'existing', next, baseline)).saved, true);
  await assert.rejects(save('metadata', 'existing', { ...next, artist: 'Veraltete Änderung' }, baseline), error => error.code === 'music_changed');
  assert.equal((await db.doc('musikredaktion_catalog/existing').get()).get('artist'), 'Testgenerator');
  const audio = { ...next, ...entry('existing', 'd'), title: next.title };
  audio.audioMetadata = entry('existing', 'd').audioMetadata.replace(hash('b'), hash('e'));
  const currentVersion = await version('existing');
  await denied(() => save('metadata', 'existing', audio, currentVersion));
  assert.equal((await save('audio', 'existing', audio, await version('existing'))).saved, true);
});
test('Gleichzeitige Pflege mit derselben Ausgangsfassung speichert genau eine Änderung', async () => {
  const before = await db.doc('musikredaktion_catalog/existing').get(), expected = await version('existing');
  const { addedAt, updatedAt, metadataAuthority, removed, audioIdentity, audioState, ramp, ...value } = before.data();
  const results = await Promise.allSettled([
    save('metadata', 'existing', { ...value, title: 'Erste konkurrierende Fassung' }, expected),
    save('metadata', 'existing', { ...value, title: 'Zweite konkurrierende Fassung' }, expected),
  ]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(results.filter(result => result.status === 'rejected' && result.reason.code === 'music_changed').length, 1);
});
test('Neue Titel brauchen Bereitstellungsrecht; aktiver Empfang allein veröffentlicht nichts', async () => {
  for (const name of ['reader', 'metadata', 'audio', 'paused']) await denied(() => save(name, 'new-publisher', entry('new-publisher')));
  assert.equal((await save('publisher', 'new-publisher', entry('new-publisher'))).saved, true);
  assert.equal((await object('GET', 'new-publisher', 'a', users.get('reader').token)).status, 200);
});
test('Erste Processing-Bestätigung ist im echten Datenspeicher reine Metadatenpflege', async () => {
  const source = entry('new-publisher'), data = JSON.parse(source.audioMetadata);
  data.Processing = { Hash: data.FileHash, Title: source.title, Artist: source.artist, Genres: ['Pop'], Seconds: 60, SampleRate: 44100, Channels: 2, GainRevision: 0, MetadataReviewed: true };
  assert.equal((await save('metadata', 'new-publisher', { ...source, audioMetadata: JSON.stringify(data) }, await version('new-publisher'))).saved, true);
  assert.equal((await db.doc('musikredaktion_catalog/new-publisher').get()).get('downloadSha256'), hash('a'));
});
test('Audio-only veröffentlicht bei großen Cover-Tags ausschließlich die unveränderte gemeinsame Taghülle', async () => {
  const id = 'large-cover', prefix = Buffer.alloc(70010), suffix = Buffer.alloc(128);
  prefix.write('ID3'); prefix[3] = 4; let size = 70000;
  for (let index = 9; index >= 6; index--) { prefix[index] = size & 127; size >>>= 7; }
  suffix.write('TAG'); const original = Buffer.concat([prefix, Buffer.from('originale Audiodaten'), suffix]);
  assert.equal((await upload(id, 'a', 'owner', original)).status, 200);
  const old = { ...entry(id), audioMetadata: '', downloadSize: original.length };
  await db.doc('musikredaktion_catalog/' + id).set({ ...old, addedAt: Timestamp.fromMillis(100000) });
  const privatePrefix = Buffer.from(prefix); privatePrefix[100] = 99;
  const privateVersion = Buffer.concat([privatePrefix, Buffer.from('geschnittene Audiodaten'), suffix]);
  assert.equal((await upload(id, 'd', users.get('audio').token, privateVersion)).status, 200);
  // Eine echte Vorbedingung verhindert, dass die Ablehnung nur ein Revisionsfehler ist.
  const expected = await version(id);
  await denied(() => save('audio', id, { ...entry(id, 'd'), audioMetadata: '', downloadSize: privateVersion.length }, expected));
  assert.equal((await object('GET', id, 'd', users.get('reader').token)).status, 403);
  const publicVersion = Buffer.concat([prefix, Buffer.from('geschnittene Audiodaten'), suffix]);
  assert.equal((await upload(id, 'e', users.get('audio').token, publicVersion)).status, 200);
  assert.equal((await save('audio', id, { ...entry(id, 'e'), audioMetadata: '', downloadSize: publicVersion.length }, await version(id))).saved, true);
  assert.equal((await object('GET', id, 'e', users.get('reader').token)).status, 200);
  assert.equal((await object('GET', id, 'a', users.get('reader').token)).status, 403);
});
test('Gemeinsame Ramp-Map nutzt nur Datenrecht, erhält die übrige Fassung und schützt manuelle Korrekturen', async () => {
  const payload = { schema: 1, scope: 'shared', catalogId: 'existing', audioHashAlgorithm: 'mp3-audiobounds-sha256-v1', audioSha256: hash('e'), state: 'corrected',
    rampMs: 18400, durationMs: 180000, analyzedUntilMs: 120000, uncertaintyMs: 0, method: 'manual', modelSha256: null,
    analysisVersion: 'manual-v1', origin: 'manual', revision: 1, updatedUtc: '2026-11-15T20:00:00.000Z' };
  const expected = await version('existing');
  for (const name of ['reader', 'publisher', 'audio']) await denied(() => service.handle(users.get(name), { operation: 'setRamp', documentId: 'existing', expectedUpdateTime: expected, ramp: payload }));
  const before = (await db.doc('musikredaktion_catalog/existing').get()).data();
  assert.equal((await service.handle(users.get('metadata'), { operation: 'setRamp', documentId: 'existing', expectedUpdateTime: expected, ramp: payload })).saved, true);
  const after = (await db.doc('musikredaktion_catalog/existing').get()).data(); assert.equal(after.audioMetadata, before.audioMetadata); assert.equal(after.downloadObject, before.downloadObject);
  const automatic = { ...payload, revision: 2, state: 'estimated', origin: 'automatic', method: 'contract-fixture', analysisVersion: 'contract-fixture-v1', modelSha256: hash('c') };
  await assert.rejects(service.handle(users.get('metadata'), { operation: 'setRamp', documentId: 'existing', expectedUpdateTime: await version('existing'), ramp: automatic }), error => error.code === 'ramp_manual_protected');
});
test('Löschvermerke sind ausschließlich Alex vorbehalten und verhindern Wiederveröffentlichung', async () => {
  for (const name of ['reader', 'metadata', 'audio', 'publisher', 'all'])
    await denied(() => service.handle(users.get(name), { operation: 'remove', documentId: 'existing', expectedUpdateTime: null }));
  assert.equal((await service.handle(users.get('alex'), { operation: 'remove', documentId: 'existing', expectedUpdateTime: await version('existing') })).saved, true);
  for (const name of ['reader', 'all']) assert.equal((await object('GET', 'existing', 'd', users.get(name).token)).status, 403);
  assert.equal((await object('DELETE', 'existing', 'd', users.get('alex').token)).status, 204);
  await assert.rejects(save('all', 'existing', entry('existing'), await version('existing')), error => error.code === 'music_removed');
});

function tagPatch(id, audioSha256, values, revision = 1) {
  return { schema: 1, scope: 'shared', catalogId: id, audioHashAlgorithm: 'mp3-audiobounds-sha256-v1', audioSha256, revision, values };
}
async function setTags(name, id, tags, expectedUpdateTime) {
  return service.handle(users.get(name), { operation: 'setTags', documentId: id, tags, expectedUpdateTime: expectedUpdateTime ?? await version(id) });
}
test('Kleine Tagpatches erhalten große Cover und Audiodatei im echten Storage und bewahren Teilfelder', async () => {
  const id = 'large-cover', before = (await db.doc('musikredaktion_catalog/' + id).get()).data();
  const original = await storageSource(before), audioHash = await mp3AudioHash(original);
  const ramp = { schema: 1, scope: 'shared', catalogId: id, audioHashAlgorithm: 'mp3-audiobounds-sha256-v1', audioSha256: audioHash,
    state: 'corrected', rampMs: 1, durationMs: 100, analyzedUntilMs: 100, uncertaintyMs: 0, method: 'manual', modelSha256: null,
    analysisVersion: 'manual-v1', origin: 'manual', revision: 1, updatedUtc: '2026-11-15T20:00:00Z' };
  await db.doc('musikredaktion_catalog/' + id).update({ ramp });
  const genres = ['Dream Pop', 'Électro-jazz / Küstenklänge'];
  const expected = await version(id), patch = tagPatch(id, audioHash, { title: 'Großer Titel', genres, year: 1999, metadataReviewed: true });
  for (const name of ['reader', 'publisher', 'audio']) await denied(() => setTags(name, id, patch, expected));
  await setTags('metadata', id, patch, expected); assert.equal((await setTags('metadata', id, patch, expected)).unchanged, true);
  await setTags('metadata', id, tagPatch(id, audioHash, { year: 0, metadataReviewed: null }, 2));
  const after = (await db.doc('musikredaktion_catalog/' + id).get()).data();
  assert.deepEqual(after.tags.values, { title: 'Großer Titel', genres, year: 0, metadataReviewed: true });
  assert.equal(after.audioMetadata, ''); assert.equal(after.downloadObject, before.downloadObject); assert.deepEqual(after.ramp, ramp);
  assert.deepEqual((await storageSource(after)).bytes, original.bytes);
  await assert.rejects(setTags('metadata', id, tagPatch(id, audioHash, { year: 2001 }, 3), expected), error => error.code === 'music_changed');
});
test('Audio-only bindet kleine Tags ohne Metadatenrecht neu; Gain und alte Ramp bleiben unabhängig', async () => {
  const id = 'large-cover', before = (await db.doc('musikredaktion_catalog/' + id).get()).data();
  const source = await storageSource(before);
  const replacement = Buffer.concat([source.bytes.subarray(0, 70010), Buffer.from('weitere geschnittene Audiodaten'), source.bytes.subarray(-128)]);
  assert.equal((await upload(id, 'f', users.get('audio').token, replacement)).status, 200);
  const next = { ...storedEntry(before), ...entry(id, 'f'), title: before.title, artist: before.artist, audioMetadata: '', downloadSize: replacement.length };
  const audioHash = await mp3AudioHash(await storageSource(next));
  await service.handle(users.get('audio'), { operation: 'upsert', documentId: id, expectedUpdateTime: await version(id), entry: next,
    audioState: { audioSha256: audioHash, gainRevision: 2 } });
  const after = (await db.doc('musikredaktion_catalog/' + id).get()).data();
  assert.deepEqual(after.tags.values, before.tags.values); assert.equal(after.tags.revision, before.tags.revision + 1);
  assert.equal(after.tags.audioSha256, audioHash); assert.equal(after.audioState.gainRevision, 2); assert.deepEqual(after.ramp, before.ramp);
  await assert.rejects(setTags('metadata', id, tagPatch(id, before.tags.audioSha256, { year: 2000 }, after.tags.revision + 1)), error => error.code === 'audio_changed');
  const expected = await version(id), revision = after.tags.revision + 1;
  const results = await Promise.allSettled([1990, 2000].map(year => setTags('metadata', id, tagPatch(id, audioHash, { year }, revision), expected)));
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(results.filter(result => result.status === 'rejected' && ['music_changed', 'tags_changed'].includes(result.reason.code)).length, 1);
});
test('Volle Metadatenablösung benötigt explizites retireTags und erhält die unveränderte Audiospur', async () => {
  const id = 'new-publisher', before = (await db.doc('musikredaktion_catalog/' + id).get()).data();
  await setTags('metadata', id, tagPatch(id, JSON.parse(before.audioMetadata).AudioHash, { year: 1999 }));
  const next = storedEntry(before), metadata = JSON.parse(next.audioMetadata); metadata.Processing.MetadataReviewed = false;
  next.audioMetadata = JSON.stringify(metadata);
  await assert.rejects(save('metadata', id, next, await version(id)), error => error.code === 'tags_changed');
  await service.handle(users.get('metadata'), { operation: 'upsert', documentId: id, expectedUpdateTime: await version(id), entry: next, retireTags: true });
  const after = (await db.doc('musikredaktion_catalog/' + id).get()).data();
  assert.equal(after.tags, null); assert.equal(after.downloadObject, before.downloadObject); assert.equal(after.audioMetadata, next.audioMetadata);
});
