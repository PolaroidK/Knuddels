'use strict';
// Tatsächliche führende Handler und echte lokale Auth-/Firestore-Emulatoren.
// Dieser Adapter ersetzt nicht die zusätzliche Prüfung des Functions-Middlewares.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { loadHandlers, KEY } = require('../firebase/test-support/relay-fixture.cjs');
const adminRequire = require('node:module').createRequire(path.resolve(__dirname, '../firebase/functions-publish/package.json'));
const { initializeApp, deleteApp } = adminRequire('firebase-admin/app');
const { getFirestore, Timestamp, FieldValue } = adminRequire('firebase-admin/firestore');
const { getAuth } = adminRequire('firebase-admin/auth');
const C = require('../firebase/functions/studio-contract');
const { empty } = require('../firebase/functions/permissions');
const HARNESS_KEY = 'synthetic_studio_v2_only_key_ABCDEFGHIJKLMNOPQRSTUVWXYZ_0123456789';
function localOnly() {
  for (const name of ['FIRESTORE_EMULATOR_HOST', 'FIREBASE_AUTH_EMULATOR_HOST'])
    if (!/^(127\.0\.0\.1|localhost):\d+$/.test(process.env[name] ?? '')) throw Error('Nur explizite lokale Emulatoren: ' + name);
  if (!/^demo-/.test(process.env.GCLOUD_PROJECT ?? '')) throw Error('Nur demo-Projekt zulässig');
}
async function seed(db, auth, project, { legacy = false } = {}) {
  const authority = legacy ? 'legacy' : 'studio', protocolEpoch = legacy ? 'legacy' : 'synthetic-cutover-v2';
  await db.doc(C.PROTOCOL).set({ contractVersion: 2, authority, protocolEpoch,
    targetReviewComplete: !legacy, eventSeq: 0, frozen: false });
  await db.doc(C.QUEUE).set({ revision: 0, nextSequence: 0 });
  await db.doc('station/current').set({ contractVersion: 2, authority, protocolEpoch,
    revision: 0, queueRevision: 0, broadcastState: 'unknown', onAir: false, wishboxOpen: false,
    moderatorNick: null, topic: null, validUntil: 0, updatedAt: Timestamp.fromMillis(0), serverTime: Timestamp.now() });
  const accounts = [];
  for (const [index, label] of ['source', 'target', 'other', 'admin'].entries()) {
    const uid = 'studio-v2-' + label, nick = 'Prüf-DJ ' + label;
    const email = label + '@studio-v2.example.invalid';
    try { await auth.getUser(uid); } catch { await auth.createUser({ uid, email, password: 'synthetic-emulator-only', emailVerified: true }); }
    await db.doc('accountPermissions/' + uid).set({ version: 1, enabled: true, revision: 1,
      ownerProtected: label === 'admin', permissions: { ...empty(), djBroadcast: true } });
    if (label === 'admin') await db.doc('permissionManagement/config').set({ version: 1, ownerUid: uid });
    await db.doc('djKnuddelsLinks/' + uid).set({ nick, normalizedNick: nick.toLowerCase(), revision: 'synthetic-link-' + index });
    await db.doc('djKnuddelsNickIndex/' + C.hash(nick.toLowerCase())).set({ uid, normalizedNick: nick.toLowerCase(), revision: 'synthetic-link-' + index });
    const access = db.doc(`users/${uid}/profiles/account/djAccess/server`);
    await access.set({ host: '127.0.0.1', port: 19990, tls: false, moderatorId: String(index + 1),
      mountpoint: '/dj0' + (index + 1), username: 'synthetic-' + label, password: 'synthetic-encoder-only',
      isPublic: false, updatedAt: Timestamp.now() });
    const response = await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=emulator-only`,
      { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'synthetic-emulator-only', returnSecureToken: true }) });
    if (!response.ok) throw Error('Synthetische Emulatoranmeldung fehlgeschlagen');
    const token = await response.json();
    accounts.push({ uid, nick, targetBindingRevision: C.targetVersion(await access.get()), idToken: token.idToken });
  }
  const work = process.env.STUDIO_V2_FIXTURE_DIR ?? path.resolve(__dirname, '../../../../build/android-radio/studio-v2'); fs.mkdirSync(work, { recursive: true });
  fs.writeFileSync(path.join(work, 'emulator-fixture.json'), JSON.stringify({ project, accounts, hmacKey: HARNESS_KEY }, null, 2));
  return accounts;
}
async function main() {
  localOnly(); const project = process.env.GCLOUD_PROJECT;
  const app = initializeApp({ projectId: project }, 'studio-v2-harness');
  const db = getFirestore(app), auth = getAuth(app);
  if (process.argv.includes('--seed')) await seed(db, auth, project, { legacy: process.argv.includes('--legacy') });
  let offset = 0;
  const clock = { get now() { return Date.now() + offset; } };
  let handlers, runtime, inFlight = 0;
  function reload() {
    const firebase = path.resolve(__dirname, '../firebase');
    for (const file of Object.keys(require.cache)) if (file.startsWith(firebase + path.sep) && !file.includes(path.sep + 'node_modules' + path.sep)) delete require.cache[file];
    handlers = require('../firebase/test-support/relay-fixture.cjs').loadHandlers(db, { Timestamp, FieldValue }, clock, [], { auth, key: HARNESS_KEY }).handlers;
    const digest = require('node:crypto').createHash('sha256');
    for (const folder of ['functions', 'functions-publish', 'functions-read', 'functions-desktop'])
      for (const name of fs.readdirSync(path.join(firebase, folder)).filter(x => x.endsWith('.js')).sort())
        digest.update(folder + '/' + name).update(fs.readFileSync(path.join(firebase, folder, name)));
    runtime = { loadedAt: new Date().toISOString(), codeHash: digest.digest('hex') };
  }
  reload();
  const port = Number(process.env.STUDIO_V2_HARNESS_PORT ?? 15002);
  const server = http.createServer(async (req, res) => {
    const route = new URL(req.url, 'http://127.0.0.1').pathname.split('/').at(-1);
    const parts = []; let size = 0;
    for await (const chunk of req) { size += chunk.length; if (size > 256000) { res.writeHead(413).end(); return; } parts.push(chunk); }
    const raw = Buffer.concat(parts);
    let body;
    try { body = req.headers['content-type']?.startsWith('application/x-www-form-urlencoded') ? Object.fromEntries(new URLSearchParams(raw.toString())) : raw.length ? JSON.parse(raw) : {}; }
    catch { res.writeHead(400).end(); return; }
    if (route === '__test-runtime' || route === '__test-reload') {
      if (route === '__test-reload') {
        if (req.method !== 'POST' || inFlight) { res.writeHead(409).end(); return; }
        reload();
      }
      res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(runtime)); return;
    }
    if (route === '__test-clock') {
      if (!Number.isSafeInteger(body.advanceMs) || Math.abs(body.advanceMs) > 600000) { res.writeHead(400).end(); return; }
      offset += body.advanceMs; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ now: clock.now })); return;
    }
    if (!['studioBroadcastAction', 'studioWishAction', 'publishKnuddelsState', 'submitWish', 'getPublicStationState', 'getWishboxStatus', 'getWishStatus'].includes(route)) { res.writeHead(404).end(); return; }
    const response = { set(k, v) { res.setHeader(k, v); return this; }, status(code) { res.statusCode = code; return this; },
      json(value) { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(value)); return this; } };
    inFlight++;
    try {
      if (['submitWish', 'getWishboxStatus', 'getWishStatus'].includes(route)) {
        const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1];
        const decoded = token ? await auth.verifyIdToken(token, true) : null;
        response.json({ data: await handlers[route]({ auth: decoded ? { uid: decoded.uid } : null, data: body.data ?? body }) });
      } else await handlers[route]({ method: req.method, body, rawBody: raw, get: key => req.headers[key.toLowerCase()] }, response);
    } catch (e) { response.status(e.status ?? 500).json({ error: { code: e.code ?? 'internal' } }); }
    finally { inFlight--; }
  });
  server.listen(port, '127.0.0.1', () => process.stdout.write(`Studio-V2-Harness: http://127.0.0.1:${port}; ausschließlich ${project}\n`));
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(async () => { await db.terminate(); await deleteApp(app); process.exit(); }));
}
if (require.main === module) main().catch(e => { process.stderr.write(e.message + '\n'); process.exitCode = 1; });
module.exports = { seed, localOnly, HARNESS_KEY };
