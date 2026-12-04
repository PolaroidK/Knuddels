const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Timestamp } = require('firebase-admin/firestore');
const { empty, flags, CATALOG } = require('../../../../functions/permissions');
const { createSharedMusic } = require('../../../shared-music');
const { sharedMusicHttp } = require('../../../shared-music-http');
const { changes, versionMatches } = require('../../../shared-music-contract');
const { tagHullsHash } = require('../../../shared-mp3-tags');
const keys = ['musicPublish', 'musicMetadataEdit', 'musicAudioEdit'];
const hash = character => character.repeat(64);
function entry(id = 'title') {
  return { title: 'Prüftitel', artist: 'Testgenerator', storageLocation: 'musicLibrary',
    downloadObject: `musikredaktion_downloads/${id}/${hash('a')}`, downloadSha256: hash('a'), downloadFileName: 'Prüftitel.mp3', downloadSize: 100,
    audioMetadata: JSON.stringify({ Version: 1, AudioHash: hash('b'), FileHash: hash('a'), FileSize: 100, Prefix: '', Suffix: '', Processing: null }) };
}
function metadataEdit(value) {
  const next = structuredClone(value), metadata = JSON.parse(next.audioMetadata);
  const prefix = Buffer.alloc(13); prefix.write('ID3'); prefix[3] = 4; prefix[9] = 3;
  next.title = 'Geprüfter Titel'; metadata.Prefix = prefix.toString('base64'); metadata.FileHash = hash('c'); metadata.FileSize = 113;
  metadata.Ramp = { StartMilliseconds: 12000, ManuallyCorrected: true };
  next.audioMetadata = JSON.stringify(metadata); return next;
}
function audioEdit(value) {
  const next = structuredClone(value), metadata = JSON.parse(next.audioMetadata);
  next.downloadSha256 = hash('d'); next.downloadObject = next.downloadObject.replace(hash('a'), hash('d')); next.downloadSize = 70;
  metadata.AudioHash = hash('e'); metadata.FileHash = hash('d'); metadata.FileSize = 70;
  next.audioMetadata = JSON.stringify(metadata); return next;
}
function setup(permissions = {}, owner = false) {
  const docs = new Map(), versions = new Map(), writes = [], uploads = [], identities = [];
  let sequence = 1;
  const version = () => new Timestamp(1794772800, sequence++);
  const ref = path => ({ path });
  const snapshot = reference => ({ exists: docs.has(reference.path), data: () => docs.get(reference.path), updateTime: versions.get(reference.path) });
  docs.set('permissionManagement/config', { version: 1, ownerUid: 'alex' });
  const uid = owner ? 'alex' : 'dj';
  docs.set('accountPermissions/' + uid, { version: 1, revision: 1, enabled: true, ownerProtected: owner, permissions: { ...empty(), ...permissions } });
  const db = { doc(path) { return { ...ref(path), get: async () => snapshot(ref(path)) }; },
    async runTransaction(action) {
      if (api.beforeTransaction) await api.beforeTransaction();
      const pending = [];
      const result = await action({ get: async reference => { assert.equal(pending.length, 0); return snapshot(reference); },
        set: (reference, value, options) => pending.push({ reference, value, merge: options?.merge }),
        update: (reference, value) => pending.push({ reference, value, merge: true }) });
      for (const { reference, value, merge } of pending) {
        docs.set(reference.path, merge ? { ...docs.get(reference.path), ...value } : value); versions.set(reference.path, version()); writes.push(reference.path);
      }
      return result;
    } };
  const service = createSharedMusic({ db, Timestamp, resolveAudioIdentity: async value => { identities.push(value.downloadObject); return hash('b'); },
    resolveTagIdentity: async value => api.privateUploadTags && value.downloadSha256 !== hash('a') ? hash('f') : tagHullsHash(Buffer.alloc(0), Buffer.alloc(0)),
    verifyDownload: async value => { if (api.audioMissing) throw Object.assign(new Error('Fehlende Audiodatei'), { status: 409, code: 'audio_unavailable' }); uploads.push(value.downloadObject); } });
  const api = { docs, versions, writes, uploads, identities, uid, service,
    seed(id = 'title', value = entry(id)) { docs.set('musikredaktion_catalog/' + id, { ...value, metadataAuthority: true, addedAt: new Timestamp(100, 3) }); versions.set('musikredaktion_catalog/' + id, version()); return value; },
    version(id = 'title') { const stamp = versions.get('musikredaktion_catalog/' + id); return stamp && new Date(stamp.seconds * 1000).toISOString().replace('.000Z', '.' + String(stamp.nanoseconds).padStart(9, '0') + 'Z'); },
    call(id, value, expected = api.version(id), audioState) { return service.handle({ uid }, { operation: 'upsert', documentId: id, expectedUpdateTime: expected ?? null, entry: value,
      ...(audioState === undefined ? {} : { audioState }) }); },
    remove(id = 'title', expected = api.version(id)) { return service.handle({ uid }, { operation: 'remove', documentId: id, expectedUpdateTime: expected ?? null }); },
    ramp(ramp, expected = api.version('title')) { return service.handle({ uid }, { operation: 'setRamp', documentId: 'title', expectedUpdateTime: expected, ramp }); },
    tags(tags, expected = api.version('title')) { return service.handle({ uid }, { operation: 'setTags', documentId: 'title', expectedUpdateTime: expected, tags }); } };
  return api;
}
const denied = action => assert.rejects(action, error => error.status === 403 && error.code === 'permission_denied');

test('Empfang ist Grundfähigkeit aktiver Arbeitskonten, keine auswählbare Freigabe', () => {
  assert.equal(CATALOG.length, 28); assert.equal(CATALOG.some(item => item.key === 'musicUse'), false);
  for (const permission of [{}, { musicUse: false }, { djBroadcast: true }]) {
    const rights = flags({ version: 1, revision: 1, enabled: true, permissions: permission });
    assert.equal(rights.musicUse, true); for (const key of keys) assert.equal(rights[key], false);
  }
  for (const row of [null, { version: 1, revision: 1, enabled: false }, { version: 1, revision: 0, enabled: true }]) assert.equal(flags(row).musicUse, false);
});

function ramp(overrides = {}) {
  return { schema: 1, scope: 'shared', catalogId: 'title', audioHashAlgorithm: 'mp3-audiobounds-sha256-v1', audioSha256: hash('b'), state: 'estimated',
    rampMs: 18400, durationMs: 180000, analyzedUntilMs: 120000, uncertaintyMs: 960, method: 'contract-fixture', modelSha256: hash('c'),
    analysisVersion: 'contract-fixture-v1', origin: 'automatic', revision: 1, updatedUtc: '2026-11-15T20:00:00.000Z', ...overrides };
}
test('Ein kleiner Ramp-Patch braucht nur Musikdatenrecht und verändert weder Audio noch übrige Tags', async () => {
  for (const permissions of [{}, { musicPublish: true }, { musicAudioEdit: true }]) { const f = setup(permissions); f.seed(); await denied(() => f.ramp(ramp())); assert.equal(f.writes.length, 0); }
  const f = setup({ musicMetadataEdit: true }), original = f.seed(); await f.ramp(ramp());
  assert.equal(f.uploads.length, 0); assert.equal(f.identities.length, 0); assert.equal(f.docs.get('musikredaktion_catalog/title').audioMetadata, original.audioMetadata);
  await f.call('title', metadataEdit(original)); assert.deepEqual(f.docs.get('musikredaktion_catalog/title').ramp, ramp());
});
test('Große Cover ohne Taghülle erhalten dieselbe Aufnahmebindung ohne erneuten Audioupload', async () => {
  const f = setup({ musicMetadataEdit: true }); f.seed('title', { ...entry(), audioMetadata: '' });
  await f.ramp(ramp()); assert.equal(f.identities.length, 1); assert.equal(f.uploads.length, 0);
  await f.ramp(ramp({ revision: 2, rampMs: 19000 })); assert.equal(f.identities.length, 1);
  await assert.rejects(f.ramp(ramp({ revision: 3, audioSha256: hash('f') })), error => error.code === 'audio_changed');
});
test('Ramp-Revision, Dokumentversion und manuelle Korrekturen sind unabhängig von der PC-Uhr geschützt', async () => {
  const f = setup({ musicMetadataEdit: true }); f.seed(); const originalVersion = f.version(); await f.ramp(ramp());
  assert.equal((await f.ramp(ramp(), originalVersion)).unchanged, true);
  await assert.rejects(f.ramp(ramp({ rampMs: 1 })), error => error.code === 'ramp_changed');
  await assert.rejects(f.ramp(ramp({ revision: 2 }), originalVersion), error => error.code === 'music_changed');
  const manual = ramp({ revision: 2, state: 'corrected', origin: 'manual', method: 'manual', analysisVersion: 'manual-v1', modelSha256: null, uncertaintyMs: 0 });
  await f.ramp(manual); await assert.rejects(f.ramp(ramp({ revision: 3 })), error => error.code === 'ramp_manual_protected');
  await f.ramp({ ...manual, revision: 3, rampMs: 17000 }); assert.equal(f.docs.get('musikredaktion_catalog/title').ramp.rampMs, 17000);
});
test('Ramp lehnt lokale Datensätze, fremde Aufnahmen und widersprüchliche beziehungsweise unbekannte Felder ab', async () => {
  const f = setup({ musicMetadataEdit: true }); f.seed();
  for (const patch of [{ scope: 'local' }, { catalogId: 'other' }, { schema: 2 }, { extra: 1 }, { rampMs: 180001 }, { rampMs: -1 },
    { rampMs: null }, { uncertaintyMs: null }, { revision: 0 }, { state: 'corrected' }, { origin: 'manual' }, { method: 'kein Leerzeichen' }, { updatedUtc: 'ungültig' }])
    await assert.rejects(f.ramp(ramp(patch)), error => error.code === 'invalid_ramp');
  await assert.rejects(f.ramp(ramp({ audioSha256: hash('f') })), error => error.code === 'audio_changed'); assert.equal(f.writes.length, 0);
  await f.ramp(ramp({ state: 'unavailable', rampMs: null, uncertaintyMs: null, analyzedUntilMs: 0, method: null, modelSha256: null, analysisVersion: null }));
});
test('Doppelte JSON-Schlüssel werden auch bei Unicode-Escapes an der HTTP-Grenze erkannt', () => {
  const { strictJson } = require('../../../shared-ramp');
  assert.throws(() => strictJson('{"ramp":{"schema":1,"\\u0073chema":1}}'), error => error.code === 'invalid_music');
  assert.deepEqual(strictJson('{"ramp":{"value":"{\\\"x\\\":1}"},"array":[{"schema":1},{"schema":2}]}').array, [{ schema: 1 }, { schema: 2 }]);
});
for (let mask = 0; mask < 8; mask++) {
  test(`Alle drei Musikfreigaben bleiben unabhängig: Kombination ${mask}`, async () => {
    const permissions = Object.fromEntries(keys.map((key, index) => [key, Boolean(mask & (1 << index))]));
    for (const [key, operation] of [
      ['musicPublish', f => f.call('new-title', entry('new-title'))],
      ['musicMetadataEdit', f => f.call('title', metadataEdit(f.seed()))],
      ['musicAudioEdit', f => f.call('title', audioEdit(f.seed()))],
    ]) {
      const f = setup(permissions);
      if (permissions[key]) assert.equal((await operation(f)).saved, true); else { await denied(() => operation(f)); assert.equal(f.writes.length, 0); }
    }
    const f = setup(permissions); f.seed(); await denied(() => f.remove()); assert.equal(f.writes.length, 0);
    assert.equal(flags({ version: 1, revision: 1, enabled: true, permissions }).djBroadcast, false);
  });
}
test('Gemischte Tag- und Audioänderungen brauchen beide passenden Freigaben', async () => {
  for (const permissions of [{ musicAudioEdit: true }, { musicMetadataEdit: true }, { musicPublish: true }]) {
    const f = setup(permissions); await denied(() => f.call('title', metadataEdit(audioEdit(f.seed())))); assert.equal(f.writes.length, 0);
  }
  const f = setup({ musicMetadataEdit: true, musicAudioEdit: true }); assert.equal((await f.call('title', metadataEdit(audioEdit(f.seed())))).saved, true);
});
test('Metadatenrecht überträgt Taghülle und Ramp ohne Audioupload; hinzugefügte Zeit und Kennung bleiben bestehen', async () => {
  const f = setup({ musicMetadataEdit: true }), next = metadataEdit(f.seed());
  await f.call('title', next); assert.equal(f.uploads.length, 0);
  const saved = f.docs.get('musikredaktion_catalog/title'); assert.equal(saved.title, next.title); assert.equal(saved.addedAt.seconds, 100);
  assert.equal(saved.metadataAuthority, true); assert.equal(f.docs.size, 3);
});
test('Veraltete Fassungen überschreiben keine gemeinsame Änderung und wiederholte identische Speicherung bleibt idempotent', async () => {
  const f = setup({ musicMetadataEdit: true }), old = f.seed(), version = f.version(), first = metadataEdit(old);
  await f.call('title', first, version);
  await assert.rejects(f.call('title', { ...first, artist: 'Zweite Änderung' }, version), error => error.code === 'music_changed');
  assert.equal(f.docs.get('musikredaktion_catalog/title').artist, old.artist);
  assert.equal((await f.call('title', first, version)).unchanged, true); assert.equal(f.writes.length, 1);
});
test('Rechteentzug zwischen Vorprüfung und Transaktion verhindert jede gemeinsame Speicherung', async () => {
  const f = setup({ musicPublish: true }); f.beforeTransaction = () => { f.docs.get('accountPermissions/dj').permissions.musicPublish = false; };
  await denied(() => f.call('new-title', entry('new-title'))); assert.equal(f.writes.length, 0); assert.equal(f.uploads.length, 0);
});
test('Pausierte Konten und alte Editorprofile haben keine gemeinsamen Schreibrechte', async () => {
  for (const mode of ['paused', 'missing']) {
    const f = setup(Object.fromEntries(keys.map(key => [key, true]))); f.seed();
    if (mode === 'paused') f.docs.get('accountPermissions/dj').enabled = false; else f.docs.delete('accountPermissions/dj');
    f.docs.set('musikredaktion_userProfiles/dj', { role: 'editor', libraryOwner: true }); await denied(() => f.remove()); await denied(() => f.call('title', metadataEdit(entry())));
    assert.equal(f.writes.length, 0);
  }
});
test('Nur gebundener Inhaber entfernt; Löschvermerk bleibt gegen Wiederveröffentlichung geschützt', async () => {
  const f = setup({}, true); f.seed(); const oldVersion = f.version();
  await assert.rejects(f.remove('title', '2026-11-15T00:00:00Z'), error => error.code === 'music_changed');
  assert.equal((await f.remove()).saved, true); assert.equal(f.docs.get('musikredaktion_catalog/title').removed, true);
  assert.equal((await f.remove('title', oldVersion)).unchanged, true);
  await assert.rejects(f.call('title', entry()), error => error.code === 'music_removed');
  f.docs.get('permissionManagement/config').ownerUid = 'anderes-konto'; await denied(() => f.remove());
});
test('Ein leerer Audioverweis darf gemeinsames Entfernen nicht umgehen', async () => {
  const f = setup({ musicAudioEdit: true, musicMetadataEdit: true }); const value = f.seed();
  await assert.rejects(f.call('title', { ...value, downloadObject: '', downloadSha256: '', downloadFileName: '', downloadSize: 0 }), error => error.code === 'invalid_music');
  assert.equal(f.writes.length, 0);
});
test('Bloße JSON-Formatierung verändert keine vorhandene gemeinsame Fassung', async () => {
  const f = setup({ musicPublish: true }), value = f.seed();
  const next = { ...value, audioMetadata: JSON.stringify(JSON.parse(value.audioMetadata), null, 2) };
  assert.equal((await f.call('title', next)).unchanged, true); assert.equal(f.writes.length, 0);
  assert.equal(f.docs.get('musikredaktion_catalog/title').audioMetadata, value.audioMetadata);
});
test('Audio-only kann einen minimalen Gainstand ohne künstlichen Tag-Processing-Stamp veröffentlichen', async () => {
  const f = setup({ musicAudioEdit: true }), value = audioEdit(f.seed());
  assert.equal(JSON.parse(value.audioMetadata).Processing, null);
  await f.call('title', value, f.version(), { audioSha256: hash('e'), gainRevision: 1 });
  const saved = f.docs.get('musikredaktion_catalog/title');
  assert.equal(saved.audioState.gainRevision, 1); assert.equal(saved.audioState.audioSha256, hash('e'));
  assert.equal(saved.audioState.downloadSha256, hash('d')); assert.equal(JSON.parse(saved.audioMetadata).Processing, null);
});
test('Minimaler Gainstand ist auch ohne Taghülle an die tatsächliche Audiospur gebunden', async () => {
  const f = setup({ musicAudioEdit: true }); f.seed('title', { ...entry(), audioMetadata: '' });
  await f.call('title', { ...audioEdit(entry()), audioMetadata: '' }, f.version(), { audioSha256: hash('b'), gainRevision: 1 });
  assert.equal(f.identities.length, 1); assert.equal(f.docs.get('musikredaktion_catalog/title').audioState.gainRevision, 1);
  await assert.rejects(f.call('title', { ...audioEdit(entry()), audioMetadata: '' }, f.version(), { audioSha256: hash('f'), gainRevision: 2 }), error => error.code === 'audio_changed');
});
test('Musikdatenrecht allein darf weder Gainstand setzen noch an eine andere Aufnahme binden', async () => {
  for (const permissions of [{ musicMetadataEdit: true }, { musicPublish: true }]) {
    const f = setup(permissions); const value = f.seed();
    await denied(() => f.call('title', value, f.version(), { audioSha256: hash('b'), gainRevision: 1 })); assert.equal(f.writes.length, 0);
  }
  const f = setup({ musicAudioEdit: true }); const value = f.seed();
  for (const state of [{ audioSha256: hash('b'), gainRevision: -1 }, { audioSha256: hash('b'), gainRevision: 1, title: 'Privat' }, null])
    await assert.rejects(f.call('title', value, f.version(), state), error => error.code === 'invalid_music');
});
test('Erste Angabenbestätigung mit vollständigem Processing-Stamp benötigt kein Audioänderungsrecht', async () => {
  const f = setup({ musicMetadataEdit: true }), value = f.seed();
  const metadata = JSON.parse(value.audioMetadata);
  metadata.Processing = { Hash: metadata.FileHash, Title: value.title, Artist: value.artist, Genres: ['Pop'], Seconds: 120, SampleRate: 44100, Channels: 2, GainRevision: 0, MetadataReviewed: true };
  await f.call('title', { ...value, audioMetadata: JSON.stringify(metadata) });
  assert.equal(f.docs.get('musikredaktion_catalog/title').downloadObject, value.downloadObject);
  assert.equal(f.uploads.length, 0);
});
test('Erste Metadatenbestätigung darf keinen unbelegten positiven Gainstand einschleusen', async () => {
  const f = setup({ musicMetadataEdit: true }), value = f.seed(), metadata = JSON.parse(value.audioMetadata);
  metadata.Processing = { Hash: metadata.FileHash, Title: value.title, Artist: value.artist, Genres: [], Seconds: 120, SampleRate: 44100, Channels: 2, GainRevision: 1 };
  await denied(() => f.call('title', { ...value, audioMetadata: JSON.stringify(metadata) }));
  f.docs.get('musikredaktion_catalog/title').audioState = { audioHashAlgorithm: 'mp3-audiobounds-sha256-v1', audioSha256: hash('b'), gainRevision: 1, downloadSha256: hash('a') };
  assert.equal((await f.call('title', { ...value, audioMetadata: JSON.stringify(metadata) })).saved, true);
});
test('Audio-only darf private Tags weder mit kleiner bekannter noch mit großer unbekannter Hülle veröffentlichen', async () => {
  for (const empty of [false, true]) {
    const f = setup({ musicAudioEdit: true }), value = f.seed('title', { ...entry(), ...(empty ? { audioMetadata: '' } : {}) });
    f.privateUploadTags = true;
    await denied(() => f.call('title', { ...audioEdit(entry()), ...(empty ? { audioMetadata: '' } : {}) }));
    assert.equal(f.writes.length, 0); assert.equal(f.docs.get('musikredaktion_catalog/title').downloadObject, value.downloadObject);
  }
});
test('Metadatenhüllen dürfen keine ungetaggten Audiodaten vor oder hinter die Aufnahme schmuggeln', async () => {
  const f = setup({ musicMetadataEdit: true }), value = f.seed();
  for (const key of ['Prefix', 'Suffix']) {
    const metadata = JSON.parse(value.audioMetadata); metadata[key] = Buffer.from('MPEG-Nutzdaten').toString('base64');
    await assert.rejects(f.call('title', { ...value, audioMetadata: JSON.stringify(metadata) }), error => error.code === 'invalid_music');
  }
  assert.equal(f.writes.length, 0);
});
test('Ungültige Eingaben und fehlendes Storageobjekt verändern weder Bestand noch Kennungen', async () => {
  const f = setup({ musicPublish: true });
  for (const value of [{ ...entry(), audioMetadata: '{kaputt' }, { ...entry(), title: '' }, { ...entry(), downloadObject: 'fremder-bereich/test' }, { ...entry(), removed: true }, { ...entry(), metadataAuthority: true }])
    await assert.rejects(f.call('title', value), error => error.code === 'invalid_music');
  await assert.rejects(f.call('../other', entry()), error => error.code === 'invalid_music');
  f.audioMissing = true; await assert.rejects(f.call('title', entry()), error => error.code === 'audio_unavailable'); assert.equal(f.writes.length, 0);
});
test('Dateiprüfsumme ohne Tagänderung benötigt eine Freigabe und Nanosekunden werden vollständig verglichen', () => {
  const before = entry(), after = entry(), metadata = JSON.parse(after.audioMetadata); metadata.FileHash = hash('f'); after.audioMetadata = JSON.stringify(metadata);
  assert.deepEqual(changes(before, after), { audio: false, metadata: true });
  assert.equal(versionMatches(new Timestamp(1794772800, 123456789), '2026-11-15T20:00:00.123456788Z'), false);
  assert.equal(versionMatches(new Timestamp(1794772800, 123456789), '2026-11-15T20:00:00.123456789Z'), true);
  const f = setup(); f.seed(); assert.equal(versionMatches(f.versions.get('musikredaktion_catalog/title'), f.version()), true);
});
test('HTTP-Grenze verlangt widerrufsgeprüftes Token und gibt keine internen Fehlerdaten aus', async () => {
  let reached = 0, revokedCheck, logged = 0;
  const handler = sharedMusicHttp({ onRequest: (_, handler) => handler, auth: { async verifyIdToken(token, check) { revokedCheck = check; if (token !== 'valid') throw Error('privat'); return { uid: 'dj' }; } },
    service: { async handle() { reached++; throw Error('interne Daten'); } }, logger: { error() { logged++; } } });
  const call = async (method, token) => { const result = {}; await handler({ method, get: () => token ? 'Bearer ' + token : '', body: {} },
    { set() { return this; }, status(code) { result.status = code; return this; }, json(value) { result.body = value; return this; } }); return result; };
  assert.equal((await call('GET', 'valid')).status, 405); assert.equal((await call('POST', '')).status, 401); assert.equal((await call('POST', 'invalid')).status, 401);
  const result = await call('POST', 'valid'); assert.equal(result.status, 500); assert.equal(JSON.stringify(result).includes('interne Daten'), false);
  assert.equal(revokedCheck, true); assert.equal(reached, 1); assert.equal(logged, 1);
});

function tags(values = { title: 'Größe und Gefühl', genres: ['Deutschpop'], year: 1999 }, revision = 1, audioSha256 = hash('b')) {
  return { schema: 1, scope: 'shared', catalogId: 'title', audioHashAlgorithm: 'mp3-audiobounds-sha256-v1', audioSha256, revision, values };
}
test('Kleine Tagpatches sind unabhängig von Audio, Cover, Gain und Ramp und benötigen nur Metadatenrecht', async () => {
  for (const permissions of [{}, { musicPublish: true }, { musicAudioEdit: true }]) {
    const f = setup(permissions); f.seed(); await denied(() => f.tags(tags())); assert.equal(f.writes.length, 0);
  }
  const f = setup({ musicMetadataEdit: true }), before = f.seed();
  f.docs.get('musikredaktion_catalog/title').ramp = ramp();
  f.docs.get('musikredaktion_catalog/title').audioState = { gainRevision: 7 };
  await f.tags(tags()); const after = f.docs.get('musikredaktion_catalog/title');
  assert.equal(after.title, 'Größe und Gefühl'); assert.equal(after.artist, before.artist);
  assert.equal(after.audioMetadata, before.audioMetadata); assert.deepEqual(after.ramp, ramp());
  assert.deepEqual(after.audioState, { gainRevision: 7 }); assert.equal(after.downloadObject, before.downloadObject);
  assert.equal(f.uploads.length, 0); assert.equal(f.identities.length, 0);
});
test('Große Hüllen werden einmal an die Aufnahme gebunden; Teilpatches und unbekannte Prüfbestätigung erhalten andere Werte', async () => {
  const f = setup({ musicMetadataEdit: true }); f.seed('title', { ...entry(), audioMetadata: '' });
  await f.tags(tags({ genres: ['Rock'], metadataReviewed: true }));
  await f.tags(tags({ year: 0, metadataReviewed: null }, 2));
  assert.deepEqual(f.docs.get('musikredaktion_catalog/title').tags.values, { genres: ['Rock'], metadataReviewed: true, year: 0 });
  assert.equal(f.identities.length, 1);
  await f.tags(tags({ genres: [] }, 3));
  assert.deepEqual(f.docs.get('musikredaktion_catalog/title').tags.values.genres, []);
  await assert.rejects(f.tags(tags({ artist: 'Fremd' }, 4, hash('f'))), error => error.code === 'audio_changed');
});
test('Tagrevision, vollständige Dokumentversion und Rechteentzug verhindern konkurrierende oder unberechtigte Änderungen', async () => {
  const f = setup({ musicMetadataEdit: true }); f.seed(); const original = f.version();
  await f.tags(tags()); assert.equal((await f.tags(tags(), original)).unchanged, true);
  await assert.rejects(f.tags(tags({ year: 2000 })), error => error.code === 'tags_changed');
  await assert.rejects(f.tags(tags({ year: 2000 }, 2), original), error => error.code === 'music_changed');
  f.beforeTransaction = () => { f.docs.get('accountPermissions/dj').permissions.musicMetadataEdit = false; };
  await denied(() => f.tags(tags({ year: 2000 }, 2))); assert.equal(f.docs.get('musikredaktion_catalog/title').tags.values.year, 1999);
});
test('Der Tagpatch beschränkt sich auf die vier bestätigten Angaben und einen belegten Prüfstand', async () => {
  const f = setup({ musicMetadataEdit: true }); f.seed();
  for (const values of [{}, { album: 'Fremd' }, { cover: '' }, { genres: 'Dream Pop' }, { genres: [''] }, { genres: ['  '] },
    { genres: [null] }, { genres: [42] }, { genres: ['x'.repeat(4097)] }, { genres: Array(4).fill('ä'.repeat(4096)) },
    { year: null }, { year: 10000 }, { title: '' }, { metadataReviewed: 'true' }, { metadataReviewed: null }])
    await assert.rejects(f.tags(tags(values)), error => error.code === 'invalid_tags');
  for (const patch of [{ scope: 'local' }, { catalogId: 'fremd' }, { revision: 0 }, { audioSha256: 'A'.repeat(64) }, { extra: true }])
    await assert.rejects(f.tags({ ...tags(), ...patch }), error => error.code === 'invalid_tags');
  assert.equal(f.writes.length, 0);
});

test('Offene und mehrere Genres bleiben unverändert erhalten; Titelkorrektur braucht kein Jahr oder Genre', async () => {
  const f = setup({ musicMetadataEdit: true }); const original = f.seed();
  const genres = ['Dream Pop', 'Électro-jazz / Küstenklänge', 'Rock'];
  await f.tags(tags({ genres, metadataReviewed: true }));
  await f.tags(tags({ title: 'Geprüfter Titel' }, 2));
  const after = f.docs.get('musikredaktion_catalog/title');
  assert.deepEqual(after.tags.values, { genres, metadataReviewed: true, title: 'Geprüfter Titel' });
  assert.equal(after.title, 'Geprüfter Titel'); assert.equal(after.artist, original.artist);
  assert.equal(after.audioMetadata, original.audioMetadata); assert.equal(after.downloadObject, original.downloadObject);
  assert.equal(f.uploads.length, 0);
});
test('Reiner Audioersatz erhält und bindet kleine Tags neu, ohne Gainstand oder Ramp umzudeuten', async () => {
  const f = setup({ musicMetadataEdit: true, musicAudioEdit: true }); const original = f.seed();
  await f.tags(tags({ genres: ['Rock'], metadataReviewed: true })); await f.ramp(ramp());
  f.docs.get('accountPermissions/dj').permissions.musicMetadataEdit = false;
  const replacement = audioEdit(original); await f.call('title', replacement);
  const after = f.docs.get('musikredaktion_catalog/title');
  assert.deepEqual(after.tags.values, { genres: ['Rock'], metadataReviewed: true });
  assert.equal(after.tags.audioSha256, hash('e')); assert.equal(after.tags.revision, 2);
  assert.equal(after.ramp.audioSha256, hash('b')); assert.equal(after.audioState, null);
});
test('Eine vollständige Tagfassung löst den kleinen Patch nur ausdrücklich mit CAS und Metadatenrecht ab', async () => {
  const f = setup({ musicMetadataEdit: true, musicAudioEdit: true }); const original = f.seed(); await f.tags(tags());
  const next = metadataEdit(original);
  await assert.rejects(f.call('title', next), error => error.code === 'tags_changed');
  const request = { operation: 'upsert', documentId: 'title', expectedUpdateTime: f.version(), entry: next, retireTags: true };
  f.docs.get('accountPermissions/dj').permissions.musicMetadataEdit = false;
  await denied(() => f.service.handle({ uid: f.uid }, request));
  f.docs.get('accountPermissions/dj').permissions.musicMetadataEdit = true;
  await assert.rejects(f.service.handle({ uid: f.uid }, { ...request, entry: { ...next, audioMetadata: '' } }), error => error.code === 'invalid_music');
  await f.service.handle({ uid: f.uid }, request); const after = f.docs.get('musikredaktion_catalog/title');
  assert.equal(after.tags, null); assert.equal(after.audioMetadata, next.audioMetadata); assert.equal(after.title, next.title);
});
test('Dateiname und Ablage bleiben neben einem Tagpatch änderbar; widersprüchliche Titel bleiben ein Konflikt', async () => {
  const f = setup({ musicMetadataEdit: true }); const original = f.seed(); await f.tags(tags());
  const next = { ...original, title: 'Größe und Gefühl', downloadFileName: 'Größe und Gefühl - Testgenerator.mp3', storageLocation: 'autoDj' };
  await f.call('title', next); const after = f.docs.get('musikredaktion_catalog/title');
  assert.equal(after.downloadFileName, next.downloadFileName); assert.equal(after.tags.revision, 1);
  await assert.rejects(f.call('title', { ...next, title: 'Veralteter Titel' }), error => error.code === 'tags_changed');
});
test('Ramp-Zeitstempel folgen dem gemeinsamen Vertrag mit höchstens sieben Nachkommastellen', () => {
  const { validateRamp } = require('../../../shared-ramp');
  for (const updatedUtc of ['2026-11-15T20:00:00Z', '2026-11-15T20:00:00.1Z', '2026-11-15T20:00:00.000Z', '2026-11-15T20:00:00.1234567Z'])
    assert.equal(validateRamp('title', ramp({ updatedUtc })).updatedUtc, updatedUtc);
  for (const updatedUtc of ['2026-11-15T20:00:00.12345678Z', '2026-11-15T20:00:00.123456789Z', '2026-11-15T20:00:00.Z', '2026-11-15T20:00:00+00:00'])
    assert.throws(() => validateRamp('title', ramp({ updatedUtc })), error => error.code === 'invalid_ramp', updatedUtc);
});
