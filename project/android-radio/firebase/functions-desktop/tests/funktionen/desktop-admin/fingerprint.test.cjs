const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { Timestamp } = require('firebase-admin/firestore');
const { createFingerprintLookup, LOOKUP_URL, MAX_RESPONSE_BYTES } = require('../../../fingerprint-lookup');
const { createFingerprintLease, LEASE_MS, SPACING_MS } = require('../../../fingerprint-lease');
const { validateLookup } = require('../../../fingerprint-contract');
const { fingerprintEmulation } = require('../../../fingerprint-emulation');
const { fingerprintHttp } = require('../../../fingerprint-http');
const uuid = 'a76199a6-5f50-4618-8f3c-251be0587d5e';
const input = () => ({ requestId: uuid, fingerprint: 'AQIDBA', duration: 30 });
const answer = () => ({ status: 'ok', results: [{ id: uuid, score: 0.8, recordings: [{ id: uuid, title: 'Prüftitel', duration: 30,
  artists: [{ id: uuid, name: 'Prüfkünstler' }], isrcs: ['DEAAA2600001'] }] }] });
const response = value => new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json' } });
function fixture({ enabled = true, revision = 1, exists = true, timeoutMs = 10000 } = {}) {
  const docs = new Map(), requests = [];
  if (exists) docs.set('accountPermissions/dj', { version: 1, revision, enabled, permissions: {} });
  let queue = Promise.resolve();
  const snapshot = ref => ({ exists: docs.has(ref.path), data: () => docs.get(ref.path) });
  const db = { doc: path => ({ path, get: async () => snapshot({ path }) }), runTransaction(action) {
    const result = queue.then(async () => {
      api.beforeTransaction?.(); const pending = [];
      const result = await action({ get: async ref => { assert.equal(pending.length, 0); return snapshot(ref); },
        set: (ref, data) => pending.push([ref.path, data]) });
      for (const [path, data] of pending) docs.set(path, data); return result;
    });
    queue = result.catch(() => {}); return result;
  } };
  const api = { db, docs, requests, time: 1000, keyReads: 0, upstream: async () => response(answer()),
    call: (value = input(), signal) => service.handle({ uid: 'dj' }, value, signal) };
  const service = createFingerprintLookup({ db, Timestamp, now: () => api.time, timeoutMs,
    getKey: () => { api.keyReads++; return 'synthetic-application-token'; },
    fetchImpl: async (url, options) => { requests.push({ url, options }); return api.upstream(url, options); } });
  return api;
}
test('Aktive Arbeitskonten recherchieren ohne gemeinsame Schreibflags; nur Aufnahmeergebnisse und Anfragebindung verlassen den Dienst', async () => {
  const f = fixture(), expected = answer(); expected.debug = 'synthetic-application-token';
  f.upstream = async () => response(expected);
  const result = await f.call();
  assert.deepEqual(result.results, answer().results); assert.equal(result.requestId, uuid); assert.equal(result.duration, 30);
  assert.equal(result.fingerprintSha256, createHash('sha256').update(input().fingerprint).digest('hex'));
  assert.equal(JSON.stringify(result).includes('synthetic-application-token'), false);
  assert.equal(f.requests[0].url, LOOKUP_URL); assert.equal(f.requests[0].options.method, 'POST');
  assert.deepEqual(f.requests[0].options.body.get('meta').split(/\s+/), ['recordings', 'isrcs']);
  assert.equal(f.requests[0].options.body.toString().includes('meta=recordings+isrcs'), true);
  assert.equal(f.requests[0].options.body.has('user'), false); assert.equal(f.requests[0].options.body.has('audio'), false);
  assert.deepEqual(f.docs.get('accountPermissions/dj').permissions, {});
});
test('Echte Anbieter-Bruchsekunden und mehrere Kandidaten bleiben formatgetreu erhalten', async () => {
  const f = fixture(), value = answer();
  value.results[0].recordings[0].duration = 345.638;
  value.results.push({ id: 'f963b3ae-c136-418e-b607-7720be9b6c68', score: 0.75,
    recordings: [{ id: uuid, title: 'Andere Aufnahme', duration: 321.373, artists: [{ id: uuid, name: 'Prüfkünstler' }], isrcs: ['DEAAA2600002'] }] });
  f.upstream = async () => response(value);
  const result = await f.call(); assert.deepEqual(result.results, value.results);
  assert.equal(result.duration, input().duration); assert.equal(result.results[0].recordings[0].duration, 345.638);
});
test('Gast, pausierte oder ungültige Arbeitszuordnung liest weder Secret noch Anbieter; Entzug im Transaktionsfenster wirkt', async () => {
  for (const options of [{ exists: false }, { enabled: false }, { revision: 0 }]) {
    const f = fixture(options); await assert.rejects(f.call(), e => e.status === 403); assert.equal(f.keyReads, 0); assert.equal(f.requests.length, 0);
  }
  const f = fixture(); f.beforeTransaction = () => { f.docs.get('accountPermissions/dj').enabled = false; };
  await assert.rejects(f.call(), e => e.status === 403); assert.equal(f.requests.length, 0);
});
test('Dauer, Fingerprintformat und genau drei Eingabefelder sind begrenzt; kanonisches terminales Base64-Padding wird erkannt', async () => {
  for (const patch of [{ requestId: 'fremd' }, { duration: 0 }, { duration: 604801 }, { duration: 1.5 }, { fingerprint: 'A' },
    { fingerprint: 'AQID+' }, { fingerprint: 'AQID BA' }, { fingerprint: 'AQID===' }, { fingerprint: 'AQIDBA=' },
    { fingerprint: 'a'.repeat(131073) }, { client: 'fremd' }, { audio: 'daten' }]) {
    const f = fixture(); await assert.rejects(f.call({ ...input(), ...patch }), e => e.status === 400 && e.code === 'invalid_lookup'); assert.equal(f.requests.length, 0);
  }
  validateLookup({ ...input(), fingerprint: 'AQIDBA==' }); validateLookup({ ...input(), fingerprint: 'AQIDBA' });
});
test('Zentrale Lease lässt nur einen laufenden Aufruf zu und hält Abstand nach Abschluss für alle Konten', async () => {
  const f = fixture(); let finish, entered;
  const ready = new Promise(resolve => { entered = resolve; });
  f.upstream = () => { entered(); return new Promise(resolve => { finish = () => resolve(response(answer())); }); };
  const first = f.call(); await ready;
  await assert.rejects(f.call(), e => e.status === 429 && e.retryAfterMs >= SPACING_MS); assert.equal(f.requests.length, 1);
  finish(); await first;
  await assert.rejects(f.call(), e => e.status === 429); f.time += SPACING_MS;
  f.upstream = async () => response(answer()); await f.call(); assert.equal(f.requests.length, 2);
  assert.equal(f.docs.get('musicResearchLimits/acoustidLookup').leaseId, null);
});
test('Abgelaufene Lease kann erneuert werden; verspätetes Freigeben löscht keine neuere Lease', async () => {
  const f = fixture(), lease = createFingerprintLease({ db: f.db, Timestamp, permissions: { get: async () => ({ musicUse: true }) }, now: () => f.time });
  const first = await lease.acquire('dj'); f.time += LEASE_MS + 1; const second = await lease.acquire('dj');
  await lease.release(first); assert.equal(f.docs.get('musicResearchLimits/acoustidLookup').leaseId, second);
  await lease.release(second); assert.equal(f.docs.get('musicResearchLimits/acoustidLookup').leaseId, null);
});
test('Anbieterfehler, übergroße Antworten, reflektierte Schlüssel und fehlende Metadaten erzeugen keine erfundene Bestätigung', async () => {
  const cases = [async () => new Response('privater Anbieterfehler', { status: 500 }),
    async () => response({ status: 'error', error: { message: 'synthetic-application-token' } }),
    async () => response({ status: 'ok', results: [{ id: uuid, score: 2 }] }),
    async () => new Response('x'.repeat(MAX_RESPONSE_BYTES + 1)),
    async () => response({ status: 'ok', results: [{ id: uuid, score: 1, recordings: [{ id: uuid, title: 'synthetic-application-token' }] }] })];
  for (const upstream of cases) {
    const f = fixture(); f.upstream = upstream;
    await assert.rejects(f.call(), e => e.status === 502 && !e.message.includes('synthetic-application-token'));
    assert.equal(f.docs.get('musicResearchLimits/acoustidLookup').leaseId, null);
  }
  const f = fixture(); f.upstream = async () => response({ status: 'ok', results: [] }); assert.deepEqual((await f.call()).results, []);
});
test('Anbieter-429 bremst nachfolgende DJs zentral und veröffentlicht keinen Anbietertext', async () => {
  const f = fixture(); f.upstream = async () => new Response('private Antwort', { status: 429, headers: { 'retry-after': '5' } });
  await assert.rejects(f.call(), e => e.status === 429 && e.retryAfterMs === 5000);
  f.time += 1000; await assert.rejects(f.call(), e => e.status === 429 && e.retryAfterMs === 4000); assert.equal(f.requests.length, 1);
});
test('Timeout und lokaler Abbruch beenden den Aufruf und geben die zentrale Lease frei', async () => {
  for (const cancel of [false, true]) {
    const f = fixture({ timeoutMs: 20 }), controller = new AbortController();
    f.upstream = (_url, { signal }) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => resolve(response(answer())), 200);
      signal.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason); }, { once: true });
    });
    const promise = f.call(input(), controller.signal); if (cancel) setTimeout(() => controller.abort(), 5);
    await assert.rejects(promise, e => e.status === (cancel ? 499 : 504));
    assert.equal(f.docs.get('musicResearchLimits/acoustidLookup').leaseId, null);
  }
});
test('Demo-Konfiguration bleibt auf ausdrücklich konfigurierte Loopback-Dienste begrenzt; Produktion erhält keine Fixture', () => {
  assert.equal(fingerprintEmulation({}), null);
  const env = { FUNCTIONS_EMULATOR: 'true', GCLOUD_PROJECT: 'demo-test', FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:1',
    FIRESTORE_EMULATOR_HOST: '127.0.0.1:2', MUSIC_FINGERPRINT_FIXTURE_URL: 'http://127.0.0.1:3/lookup' };
  assert.equal(fingerprintEmulation(env).lookupUrl, env.MUSIC_FINGERPRINT_FIXTURE_URL);
  for (const patch of [{ GCLOUD_PROJECT: 'radio-mischwerk' }, { MUSIC_FINGERPRINT_FIXTURE_URL: 'https://example.invalid/lookup' },
    { MUSIC_FINGERPRINT_FIXTURE_URL: 'http://127.0.0.1:3/submit' }]) assert.equal(fingerprintEmulation({ ...env, ...patch }).getKey(), '');
});
test('HTTP-Grenze erzwingt widerrufsgeprüfte Anmeldung, Secretbindung, Methoden- und JSON-Schutz', async () => {
  let options, revoked, calls = 0;
  const secret = {};
  const handler = fingerprintHttp({ secret, onRequest: (value, handler) => { options = value; return handler; },
    auth: { verifyIdToken: async (token, check) => { revoked = check; if (token !== 'valid') throw Error('privat'); return { uid: 'dj' }; } },
    service: { handle: async () => { calls++; throw Error('interner privater Text'); } }, logger: { error() {} } });
  assert.equal(options.maxInstances, 1); assert.equal(options.concurrency, 1); assert.deepEqual(options.secrets, [secret]);
  async function call(method, token, rawBody) {
    const result = {};
    await handler({ method, get: () => token && 'Bearer ' + token, body: input(), rawBody }, {
      set() { return this; }, status(code) { result.status = code; return this; }, json(value) { result.body = value; return this; } }); return result;
  }
  assert.equal((await call('GET', '')).status, 405); assert.equal((await call('POST', '')).status, 401);
  assert.equal((await call('POST', 'invalid')).status, 401);
  assert.equal((await call('POST', 'valid', Buffer.from('{"duration":1,"duration":2}'))).status, 400);
  const result = await call('POST', 'valid'); assert.equal(result.status, 500); assert.equal(calls, 1); assert.equal(revoked, true);
  assert.equal(JSON.stringify(result).includes('privat'), false);
});
