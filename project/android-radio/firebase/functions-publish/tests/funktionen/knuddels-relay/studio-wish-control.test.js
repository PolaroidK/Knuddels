const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash, randomUUID } = require('node:crypto');
const { fixture, NOW, projection, signedRequest } = require('../../../../test-support/relay-fixture.cjs');
const { empty } = require('../../../../functions/permissions');
function grant(f, uid, permissions) { f.docs.set('accountPermissions/' + uid, { version: 1, enabled: true, revision: 1, ownerProtected: permissions.musicManage === true, permissions: { ...empty(), ...permissions } }); if(permissions.musicManage)f.docs.set('permissionManagement/config',{version:1,ownerUid:uid}); }
const key = id => createHash('sha256').update(id).digest('hex');
const control = { version: 1, nick: 'Prüf-DJ', sessionId: 'native-session-00000001' };
const wish = { submissionId: 'knuddels:42', state: 'queued', position: 1, sourceUpdatedAt: NOW,
  active: true, text: 'Prüfinterpret – Prüftitel', origin: 'knuddels' };
function state(time, binding = control, results = []) {
  return { ...projection(time), station: { ...projection(time).station, onAir: true, moderatorNick: binding?.nick || 'Prüf-DJ' },
    studioWishControl: binding, studioWishResults: results };
}
async function action(f, body, token = 'studio-test-token', method = 'POST') {
  const result = {};
  const response = { set() { return this; }, status(value) { result.status = value; return this; },
    json(value) { result.body = JSON.parse(JSON.stringify(value)); return this; } };
  await f.handlers.studioWishAction({ method, body, get: () => token ? `Bearer ${token}` : '' }, response);
  return result;
}
function request(changes = {}) {
  return { operation: 'submit', requestId: randomUUID(), submissionId: wish.submissionId, action: 'accept',
    expectedState: wish.state, expectedPosition: wish.position, expectedSourceUpdatedAt: wish.sourceUpdatedAt,
    beforeSubmissionId: null, issuedAt: NOW, ...changes };
}
function seedLink(f, uid = 'studio-dj', nick = 'Prüf-DJ', revision = 'linked-1') {
  const normalizedNick = nick.trim().normalize('NFC').toLowerCase();
  f.docs.set('djKnuddelsLinks/' + uid, { nick, normalizedNick, revision });
  f.docs.set('djKnuddelsNickIndex/' + key(normalizedNick), { uid, normalizedNick, revision });
  grant(f, uid, { djBroadcast: true });
  f.docs.set('users/' + uid + '/profiles/account/djAccess/server', { username: 'synthetischer-dj' });
}
const noWishControl = f => assert.equal([...f.docs.keys()].some(key => key.startsWith('liveStudioWishControl/') || key.startsWith('liveStudioWishCommands/')), false);

test('Wunschaktionen ohne Vertragsversion verlangen Anmeldung und POST und sind danach entfallen', async () => {
  const f = fixture();
  seedLink(f);
  for (const token of ['', 'invalid']) assert.equal((await action(f, { operation: 'status' }, token)).status, 401);
  assert.equal((await action(f, {}, '', 'GET')).status, 405);
  for (const body of [{ operation: 'status' }, { operation: 'status', requestIds: [randomUUID()] }, request(), {}]) {
    const result = await action(f, body);
    assert.equal(result.status, 409);
    assert.deepEqual(result.body, { error: { code: 'unsupported_version' } });
  }
  noWishControl(f);
});

test('Knuddels-V1-Felder der früheren Wunschregie bleiben zulässig, erzeugen aber keine Aufträge', async () => {
  const f = fixture();
  seedLink(f);
  f.docs.set('liveStudioWishes/' + key(wish.submissionId), { ...wish });
  assert.equal((await f.call(signedRequest(projection(NOW)))).body.studioWishCommands, undefined);
  const result = { commandId: key('alt'), sessionId: control.sessionId, state: 'applied', reason: null };
  const reply = await f.call(signedRequest(state(NOW + 1, control, [result])));
  assert.equal(reply.statusCode, 200);
  assert.deepEqual(reply.body.studioWishCommands, []);
  assert.deepEqual((await f.call(signedRequest(state(NOW + 2, null)))).body.studioWishCommands, undefined);
  noWishControl(f);
});

test('Ungültige V1-Steuerfelder bleiben gesperrt', async () => {
  const f = fixture();
  seedLink(f);
  assert.equal((await f.call(signedRequest(state(NOW + 1, { ...control, role: 'admin' })))).statusCode, 400);
  assert.equal((await f.call(signedRequest(state(NOW + 1, { ...control, uid: 'behauptete-uid' })))).statusCode, 400);
  const forged = state(NOW + 2); forged.studioWishControl = { ...forged.studioWishControl, nick: 'Fremder Nick' };
  assert.equal((await f.call(signedRequest(forged))).statusCode, 400);
  const badResult = state(NOW + 3, control, [{ commandId: '../fremd', sessionId: control.sessionId, state: 'applied', reason: null }]);
  assert.equal((await f.call(signedRequest(badResult))).statusCode, 400);
  noWishControl(f);
});

test('Knuddels-Nicks werden nur durch Redaktion eindeutig einem vorhandenen DJ-Konto zugeordnet', async () => {
  const f = fixture();
  f.docs.set('users/target-dj/profiles/account/djAccess/server', {});
  grant(f, 'target-dj', { djBroadcast: true });
  const input = { operation: 'setDjKnuddelsLink', uid: 'target-dj', knuddelsNick: '  Öffentlicher DJ  ' };
  assert.equal((await action(f, input)).status, 403);
  grant(f, 'studio-dj', { musicUse: true, musicManage: true, djBroadcast: true });
  assert.deepEqual((await action(f, input)).body, { saved: true, knuddelsNick: 'Öffentlicher DJ' });
  const link = f.docs.get('djKnuddelsLinks/target-dj');
  assert.equal(link.normalizedNick, 'öffentlicher dj');
  assert.equal(f.docs.get('djKnuddelsNickIndex/' + key(link.normalizedNick)).uid, 'target-dj');
  const writes = f.writes.length;
  await action(f, input);
  assert.equal(f.writes.length, writes, 'Gleiche Wiederholung nach verlorener Antwort verändert keine Freigabe');
  f.docs.set('users/other-dj/profiles/account/djAccess/server', {});
  grant(f, 'other-dj', { djBroadcast: true });
  assert.equal((await action(f, { ...input, uid: 'other-dj', knuddelsNick: 'ÖFFENTLICHER DJ' })).body.error.code, 'nickname_already_linked');
  assert.equal(f.docs.has('djKnuddelsLinks/other-dj'), false);
  assert.equal((await action(f, { ...input, extra: 'role' })).status, 400);
  assert.equal((await action(f, { ...input, knuddelsNick: 'x'.repeat(51) })).status, 400);
});

test('Fehlende oder deaktivierte Konten und DJ-Zugänge können keine Zuordnung erhalten', async () => {
  for (const options of [{ missingAuthUsers: ['target'] }, { disabledAuthUsers: ['target'] }]) {
    const f = fixture([], null, options);
    grant(f, 'studio-dj', { musicUse: true, musicManage: true, djBroadcast: true });
    f.docs.set('users/target/profiles/account/djAccess/server', {});
  grant(f, 'target', { djBroadcast: true });
    assert.equal((await action(f, { operation: 'setDjKnuddelsLink', uid: 'target', knuddelsNick: 'Prüfnick' })).body.error.code, 'dj_account_unavailable');
    assert.equal(f.docs.has('djKnuddelsLinks/target'), false);
  }
  const f = fixture();
  grant(f, 'studio-dj', { musicUse: true, musicManage: true, djBroadcast: true });
  assert.equal((await action(f, { operation: 'setDjKnuddelsLink', uid: 'target', knuddelsNick: 'Prüfnick' })).body.error.code, 'dj_access_required');
});
