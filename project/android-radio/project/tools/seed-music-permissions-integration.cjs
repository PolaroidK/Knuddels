const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const project = 'demo-mischwerk-music-integration';
const root = path.resolve(__dirname, '../..'), work = path.join(root, '../../build/android-radio/music-permissions-integration');
const hosts = { auth: '127.0.0.1:19499', firestore: '127.0.0.1:18481', storage: '127.0.0.1:19599', functions: '127.0.0.1:15501' };
for (const value of Object.values(hosts)) assert.match(value, /^127\.0\.0\.1:\d+$/);
const firebase = require('../firebase/functions/permissions');
const authBase = `http://${hosts.auth}/identitytoolkit.googleapis.com/v1/`;
const documentsBase = `http://${hosts.firestore}/v1/projects/${project}/databases/(default)/documents/`;
async function json(url, method = 'GET', body, token) {
  const response = await fetch(url, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(30000) });
  const value = await response.json(); if (!response.ok) throw Error(`Lokaler Emulatorcheck fehlgeschlagen: HTTP ${response.status}`); return value;
}
function fields(value) {
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, typeof item === 'boolean' ? { booleanValue: item }
    : typeof item === 'number' ? { integerValue: String(item) } : typeof item === 'object' ? { mapValue: { fields: fields(item) } } : { stringValue: item }]));
}
(async () => {
  const target = path.join(work, 'connection.json');
  if (process.argv.includes('--restore-auth')) {
    const connection = JSON.parse(fs.readFileSync(target, 'utf8'));
    assert.equal(connection.syntheticOnly, true); assert.equal(connection.projectId, project);
    assert.deepEqual(connection.hosts, hosts); assert.equal(connection.accounts.length, 7);
    const expected = ['owner', 'receiver', 'publisher', 'metadata', 'audio', 'all', 'paused'];
    assert.deepEqual(connection.accounts.map(account => account.name), expected);
    for (const account of connection.accounts) {
      assert.equal(account.email, `music-${account.name}@example.invalid`);
      const lookup = await json(authBase + `projects/${project}/accounts:lookup`, 'POST', { localId: [account.uid] }, 'owner');
      if (!lookup.users?.length) {
        const restored = await json(authBase + 'accounts:signUp?key=emulator-only', 'POST', {
          localId: account.uid, email: account.email, password: account.password, emailVerified: true,
        }, 'owner');
        assert.equal(restored.localId, account.uid);
      } else assert.equal(lookup.users[0].email, account.email);
      const login = await json(authBase + 'accounts:signInWithPassword?key=emulator-only', 'POST', {
        email: account.email, password: account.password, returnSecureToken: true,
      });
      assert.equal(login.localId, account.uid);
    }
    console.log('Sieben synthetische Auth-Konten mit bisherigen UIDs wiederhergestellt; Firestore und Verbindungsdatei unverändert.');
    return;
  }
  if (fs.existsSync(target)) throw Error('Vorhandene Integrationsverbindung wird nicht ungeprüft überschrieben.');
  const accounts = [];
  for (const [name, rights] of [['owner', { owner: true }], ['receiver', {}], ['publisher', { musicPublish: true }],
    ['metadata', { musicMetadataEdit: true }], ['audio', { musicAudioEdit: true }], ['all', { musicPublish: true, musicMetadataEdit: true, musicAudioEdit: true }], ['paused', { paused: true }]]) {
    const email = `music-${name}@example.invalid`, password = 'Emulator-only-MischWerk-123!';
    const user = await json(authBase + 'accounts:signUp?key=emulator-only', 'POST', { email, password, returnSecureToken: true });
    await json(authBase + `projects/${project}/accounts:update`, 'POST', { localId: user.localId, emailVerified: true }, 'owner');
    await json(documentsBase + 'accountPermissions/' + user.localId, 'PATCH', { fields: fields({ version: 1, revision: 1, enabled: !rights.paused,
      ownerProtected: Boolean(rights.owner), permissions: { ...firebase.empty(), ...Object.fromEntries(firebase.ASSIGNABLE_KEYS.map(key => [key, rights[key] === true])) } }) }, 'owner');
    if (rights.owner) await json(documentsBase + 'permissionManagement/config', 'PATCH', { fields: fields({ version: 1, ownerUid: user.localId }) }, 'owner');
    accounts.push({ name, uid: user.localId, email, password });
  }
  const owner = accounts.find(value => value.name === 'owner');
  const login = await json(authBase + 'accounts:signInWithPassword?key=emulator-only', 'POST', { email: owner.email, password: owner.password, returnSecureToken: true });
  const url = `http://${hosts.functions}/${project}/europe-west3/manageAccountPermissions`;
  const own = await json(url, 'POST', { operation: 'self' }, login.idToken);
  assert.equal(own.canManagePermissions, true); assert.equal(own.catalog.length, 8);
  const writer = await fetch(`http://${hosts.functions}/${project}/europe-west3/syncSharedMusic`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  assert.equal(writer.status, 401);
  const config = { syntheticOnly: true, projectId: project, apiKey: 'emulator-only', databaseId: '(default)',
    storageBucket: 'radio-mischwerk.firebasestorage.app', hosts, accounts,
    authBase, documentsBase, storageBase: `http://${hosts.storage}/v0/b/radio-mischwerk.firebasestorage.app/o`,
    functionsBase: `http://${hosts.functions}/${project}/europe-west3/` };
  fs.writeFileSync(target, JSON.stringify(config, null, 2));
  console.log('Tatsächlicher Functions-HTTP-Writer und Auth geprüft; sieben ausschließlich synthetische Emulator-Konten vorbereitet. Verbindung: ' + target);
})().catch(error => { console.error(error.message); process.exitCode = 1; });
