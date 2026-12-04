const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createRequire } = require('node:module');
const dependencies = createRequire(path.resolve(__dirname, '../../../../firebase/functions-desktop/package.json'));
const { initializeApp, deleteApp } = dependencies('firebase-admin/app');
const { getFirestore, Timestamp } = dependencies('firebase-admin/firestore');
const { getAuth } = dependencies('firebase-admin/auth');
const { createFingerprintLookup } = require('../../../../firebase/functions-desktop/fingerprint-lookup');
const { fingerprintHttp } = require('../../../../firebase/functions-desktop/fingerprint-http');
const project = process.env.GCLOUD_PROJECT;
assert.match(project || '', /^demo-/, 'Nur ein Demoprojekt der Emulatoren ist zulässig');
for (const host of [process.env.FIREBASE_AUTH_EMULATOR_HOST, process.env.FIRESTORE_EMULATOR_HOST]) assert.match(host || '', /^127\.0\.0\.1:\d+$/);
const app = initializeApp({ projectId: project }, 'fingerprint-lookup-tests'), db = getFirestore(app), auth = getAuth(app);
const accounts = {}, calls = [];
const input = { requestId: 'a76199a6-5f50-4618-8f3c-251be0587d5e', fingerprint: 'AQIDBA', duration: 30 };
let time = 20000, upstream = async () => new Response('{"status":"ok","results":[]}');
const service = createFingerprintLookup({ db, Timestamp, now: () => time, getKey: () => 'synthetic-application-token',
  fetchImpl: async () => { calls.push(time); return upstream(); } });
const handler = fingerprintHttp({ onRequest: (_options, handler) => handler, auth, service, secret: {}, logger: { error() {} } });
async function call(name, value = input) {
  const result = {};
  await handler({ method: 'POST', body: value, get: () => accounts[name] && 'Bearer ' + accounts[name].token }, {
    set() { return this; }, status(code) { result.status = code; return this; }, json(value) { result.body = value; return this; },
  });
  return result;
}
before(async () => {
  await db.doc('musicResearchLimits/acoustidLookup').delete();
  for (const name of ['active', 'other', 'paused', 'listener']) {
    const response = await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=emulator-only`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"returnSecureToken":true}',
    });
    assert.equal(response.status, 200); const account = await response.json(); accounts[name] = { uid: account.localId, token: account.idToken };
    if (name !== 'listener') await db.doc('accountPermissions/' + account.localId).set({ version: 1, revision: 1, enabled: name !== 'paused', permissions: {} });
  }
});
after(async () => { await db.terminate(); await deleteApp(app); });
test('Reale Authentisierung erlaubt aktives Konto ohne Schreibrechte und sperrt Gast, Pause sowie fehlendes Token', async () => {
  assert.equal((await call('active')).status, 200);
  assert.equal((await call('paused')).status, 403); assert.equal((await call('listener')).status, 403); assert.equal((await call('absent')).status, 401);
  assert.equal(calls.length, 1);
  for (const name of ['active', 'other', 'paused']) {
    const url = `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/${project}/databases/(default)/documents/musicResearchLimits/acoustidLookup`;
    assert.equal((await fetch(url, { headers: { authorization: 'Bearer ' + accounts[name].token } })).status, 403);
    assert.equal((await fetch(url, { method: 'PATCH', headers: { authorization: 'Bearer ' + accounts[name].token, 'content-type': 'application/json' }, body: '{"fields":{}}' })).status, 403);
  }
});
test('Zwei echte Konten und Firestoretransaktionen teilen eine einzige Anbieter-Lease einschließlich Abstand nach Abschluss', async () => {
  time += 1000; let finish, entered;
  const ready = new Promise(resolve => { entered = resolve; });
  upstream = () => { entered(); return new Promise(resolve => { finish = () => resolve(new Response('{"status":"ok","results":[]}')); }); };
  const first = call('active'); await ready;
  const denied = await call('other'); assert.equal(denied.status, 429); assert.equal(denied.body.error.retryAfterMs, 15000);
  finish(); assert.equal((await first).status, 200);
  assert.equal((await call('other')).status, 429);
  upstream = async () => new Response('{"status":"ok","results":[]}'); time += 400;
  assert.equal((await call('other')).status, 200); assert.equal(calls.length, 3);
});
test('Entzug und widerrufenes echtes Konto verhindern weitere Anbieteraufrufe', async () => {
  time += 1000; await db.doc('accountPermissions/' + accounts.active.uid).update({ enabled: false });
  assert.equal((await call('active')).status, 403);
  await auth.deleteUser(accounts.other.uid); assert.equal((await call('other')).status, 401); assert.equal(calls.length, 3);
});
