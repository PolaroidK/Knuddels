const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function fixture({ role = 'editor', dj = true, failCreate = false } = {}) {
  const created = [], removed = [], roleWrites = [], revocationChecks = [];
  const auth = {
    // Synthetische Tokens: 'revoked' gilt nur ohne Widerrufsprüfung, 'unverified' trägt keine bestätigte E-Mail.
    async verifyIdToken(token, checkRevoked) {
      revocationChecks.push(checkRevoked === true);
      if (token === 'revoked' && checkRevoked !== true) return { uid: 'caller', email_verified: true };
      if (token === 'unverified') return { uid: 'caller', email_verified: false };
      if (token !== 'valid') throw new Error('invalid');
      return { uid: 'caller', email_verified: true };
    },
    async createUser(input) { if (failCreate) throw new Error('isolated-create-error'); created.push(input); return { uid: 'new-account' }; },
    async deleteUser(uid) { removed.push(uid); },
    async getUser() { return { disabled: false }; },
  };
  const db = {
    collection(name) {
      assert.equal(name, 'musikredaktion_userProfiles');
      return { doc(uid) { return {
        async get() { return { exists: Boolean(role), get: key => key === 'role' ? role : undefined }; },
        async create(data) { roleWrites.push({ uid, data }); },
      }; } };
    },
    doc(location) {
      const value = location === 'permissionManagement/config' ? { version: 1, ownerUid: 'caller' }
        : location === 'accountPermissions/caller' ? { version: 1, enabled: true, revision: 1, ownerProtected: role === 'editor', permissions: { djBroadcast: dj } } : null;
      return { get: async () => ({ exists: location.endsWith('/djAccess/server') ? dj : Boolean(value), data: () => value }) };
    },
    collectionGroup(name) { assert.equal(name, 'djAccess'); return { get: async () => ({ docs: [] }) }; },
  };
  const exports = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../../../index.js'), 'utf8'), {
    exports,
    require(name) {
      if (name === 'firebase-admin/app') return { initializeApp() {} };
      if (name === 'firebase-admin/auth') return { getAuth: () => auth };
      if (name === 'firebase-admin/storage') return { getStorage: () => ({}) };
      if (name === './shared-music') return require('../../../shared-music');
      if (name === './shared-music-http') return require('../../../shared-music-http');
      if (name === './shared-music-contract') return require('../../../shared-music-contract');
      if (name === './shared-audio-identity') return require('../../../shared-audio-identity');
      if (name === './fingerprint-lookup') return require('../../../fingerprint-lookup');
      if (name === './fingerprint-http') return require('../../../fingerprint-http');
      if (name === './fingerprint-emulation') return require('../../../fingerprint-emulation');
      if (name === 'firebase-functions/params') return { defineSecret: () => ({ value: () => { throw Error('Keine echten Schlüssel im Test.'); } }) };
      if (name === 'firebase-admin/firestore') return { getFirestore: () => db };
      if (name === 'firebase-functions') return { logger: { error() {} } };
      if (name === './permissions.generated') return require('../../../../functions/permissions');
      if (name === './account-permissions') return require('../../../account-permissions');
      if (name === './account-admin') return require('../../../account-admin');
      if (name === 'firebase-functions/v2/https') return { onRequest: (_options, handler) => handler };
      throw new Error('Unerwartete Abhängigkeit.');
    },
  });
  async function call(name, { method = 'POST', token = 'valid', body = { email: 'neu@example.invalid' } } = {}) {
    const result = {};
    const response = { set() { return this; }, status(code) { result.status = code; return this; }, json(data) { result.data = data; return this; } };
    await exports[name]({ method, body, get: () => token ? `Bearer ${token}` : '' }, response);
    return JSON.parse(JSON.stringify(result));
  }
  return { call, created, removed, roleWrites, revocationChecks, names: Object.keys(exports) };
}

test('Bestehende Desktop-Endpunkte und zentrale Berechtigungsverwaltung werden exportiert', () => {
  assert.deepEqual(fixture().names.sort(), ['createMusikredaktionAccount', 'listDjAccounts', 'lookupMusicFingerprint', 'manageAccountPermissions', 'syncSharedMusic']);
});
for (const name of ['createMusikredaktionAccount', 'listDjAccounts', 'syncSharedMusic', 'lookupMusicFingerprint']) {
  test(`${name}: HTTP-Methode und gültige Anmeldung bleiben erforderlich`, async () => {
    const f = fixture();
    assert.equal((await f.call(name, { method: 'GET' })).status, 405);
    assert.equal((await f.call(name, { token: '' })).status, 401);
    assert.equal((await f.call(name, { token: 'ungültig' })).status, 401);
    assert.equal(f.created.length, 0);
  });
}
test('Ein normales Radio-Konto oder requester darf keine Konten oder Rollen vergeben', async () => {
  for (const role of ['', 'requester', 'scheduleEditor', 'admin']) {
    const f = fixture({ role });
    assert.equal((await f.call('createMusikredaktionAccount')).status, 403);
    assert.equal(f.created.length, 0);
  }
});
test('Nur die Verwaltung legt Konten ohne selbst gewählte Zusatzrechte an', async () => {
  const f = fixture();
  assert.equal((await f.call('createMusikredaktionAccount', { body: { email: 'kein-konto' } })).status, 400);
  const result = await f.call('createMusikredaktionAccount', { body: { email: 'Neu@example.invalid', role: 'editor', libraryOwner: true } });
  assert.equal(result.status, 201);
  // Keine Anzeigekopie in musikredaktion_userProfiles mehr; Rechte folgen ausschließlich accountPermissions.
  assert.equal(f.roleWrites.length, 0);
});
test('Fehlgeschlagene Kontoanlage meldet einen internen Fehler ohne Schreibvorgänge', async () => {
  const f = fixture({ failCreate: true });
  assert.equal((await f.call('createMusikredaktionAccount')).status, 500);
  assert.equal(f.created.length, 0); assert.equal(f.roleWrites.length, 0); assert.deepEqual(f.removed, []);
});
test('Die DJ-Auswahl verlangt weiterhin einen eigenen DJ-Zugang statt bloßer Web-Anmeldung', async () => {
  assert.equal((await fixture({ dj: false }).call('listDjAccounts')).status, 403);
  assert.deepEqual(await fixture().call('listDjAccounts'), { status: 200, data: { accounts: [] } });
});
test('Alle Desktop-Endpunkte prüfen widerrufene Sitzungen (checkRevoked)', async () => {
  for (const name of ['createMusikredaktionAccount', 'listDjAccounts', 'manageAccountPermissions', 'syncSharedMusic', 'lookupMusicFingerprint']) {
    const f = fixture();
    assert.equal((await f.call(name, { token: 'revoked' })).status, 401, name);
    assert.ok(f.revocationChecks.length > 0 && f.revocationChecks.every(Boolean), name);
    assert.equal(f.created.length, 0);
  }
});
test('Kontoanlage verlangt eine bestätigte E-Mail-Adresse der Kontoinhaberschaft', async () => {
  const f = fixture();
  assert.deepEqual(await f.call('createMusikredaktionAccount', { token: 'unverified' }), { status: 403, data: { error: { code: 'permission-denied' } } });
  assert.equal(f.created.length, 0);
  assert.equal(f.roleWrites.length, 0);
});
test('Erfolgreiche Kontoanlage behält den bisherigen Antwortvertrag', async () => {
  const f = fixture();
  assert.deepEqual(await f.call('createMusikredaktionAccount', { body: { email: ' Neu@Example.invalid ' } }),
    { status: 201, data: { uid: 'new-account', email: 'neu@example.invalid', role: '', needsPermissionAssignment: true } });
  assert.deepEqual(f.created, [{ email: 'neu@example.invalid', emailVerified: false, disabled: false }]);
});
test('Fehlende Methode und Anmeldung behalten ihre bisherigen Fehlercodes', async () => {
  const f = fixture();
  assert.deepEqual(await f.call('createMusikredaktionAccount', { method: 'GET' }), { status: 405, data: { error: { code: 'method-not-allowed' } } });
  assert.deepEqual(await f.call('listDjAccounts', { token: '' }), { status: 401, data: { error: { code: 'unauthenticated' } } });
  assert.deepEqual(await f.call('manageAccountPermissions', { method: 'GET' }),
    { status: 405, data: { error: { code: 'method_not_allowed', message: 'Bitte verwende die Berechtigungsverwaltung im Programm.' } } });
});
