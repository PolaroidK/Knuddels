const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { fixture } = require('../../../../test-support/relay-fixture.cjs');
const { empty: allEmpty, PAGE_KEYS, createPermissions } = require('../../../../functions/permissions');
// Rechteschema 3: alle Einzelrechte ohne den abgeleiteten Sammelschlüssel homepageEdit.
const empty = () => Object.fromEntries(Object.entries(allEmpty()).filter(([key]) => key !== 'homepageEdit'));
const { createAccountPermissions } = require('../../../account-permissions');

function setup() {
  const f = fixture();
  // Eigenständiger transaktionaler Datenspeicher mit derselben Read-vor-Write-Prüfung.
  const docs = f.docs, writes = [];
  const snapshot = path => ({ exists: docs.has(path), data: () => docs.get(path) });
  const ref = path => ({ path, collection: name => ({ doc: id => ref(path + '/' + name + '/' + id) }),
    get: async () => snapshot(path) });
  const db = { doc: ref, collection: path => ({ orderBy: () => ({ limit: () => ({ get: async () => ({ docs: [...docs].filter(([key]) => key.startsWith(path + '/')).map(([, value]) => ({ data: () => value })) }) }) }) }),
    runTransaction: async action => {
      const pending = [];
      const result = await action({ get: async reference => { assert.equal(pending.length, 0, 'Alle Rechte- und Revisionslesevorgänge vor Writes'); return snapshot(reference.path); },
        set: (reference, value, options) => pending.push([reference.path, value, options]),
        create: (reference, value) => { assert.equal(docs.has(reference.path), false); pending.push([reference.path, value]); } });
      for (const [path, value, options] of pending) { docs.set(path, options?.merge ? { ...docs.get(path), ...value } : value); writes.push(path); }
      return result;
    } };
  docs.set('permissionManagement/config', { version: 1, ownerUid: 'manager', libraryAuthorityUid: 'manager' });
  docs.set('accountPermissions/manager', { version: 1, revision: 1, enabled: true, ownerProtected: true, permissions: Object.fromEntries(Object.keys(empty()).map(key => [key, true])) });
  const users = [{ uid: 'manager', email: 'verwaltung@example.invalid' }, { uid: 'member', email: 'neu@example.invalid' },
    { uid: 'disabled', email: 'gesperrt@example.invalid', disabled: true }, { uid: 'anonymous' }];
  const auth = { getUser: async uid => { const user = users.find(user => user.uid === uid); if (!user) throw Error('missing'); return user; },
    listUsers: async () => ({ users }) };
  const api = createAccountPermissions({ db, auth, Timestamp: f.Timestamp });
  return { ...f, writes, api, rights: createPermissions({ db }), call: (input, caller = { uid: 'manager', email_verified: true }) => api.handle(caller, ['self','list','save'].includes(input.operation) ? { ...input, schemaVersion: 3 } : input) };
}
function save(overrides = {}) {
  return { operation: 'save', uid: 'member', expectedRevision: 0, expectedNameRevision: 0, displayName: 'Interner Prüfkollege', enabled: true,
    permissions: { ...empty(), musicPublish: true }, ...overrides };
}

test('Fehlende gespeicherte Schlüssel bedeuten keine Freigabe', async () => {
  const f = setup();
  f.docs.set('accountPermissions/member', {version:1,revision:1,enabled:true,ownerProtected:false,permissions:{scheduleEdit:true,chartsManage:true,homepageEdit:true}});
  const rights = await f.rights.get('member');
  assert.equal(rights.scheduleEdit,true); assert.equal(rights.chartsManage,true); assert.equal(rights.homepageEdit,true);
  assert.equal(rights.designManage,false); assert.equal(rights.chartsView,false);
  for (const key of Object.values(PAGE_KEYS)) assert.equal(rights[key],false,key);
  const row = (await f.call({operation:'list'})).accounts.find(row=>row.uid==='member');
  assert.equal(row.permissions.designManage,false); assert.equal(row.permissions.chartsView,false);
});
test('Kontenliste und Speichern verlangen Rechteschema 3; die eigene Abfrage bleibt ohne Schema nutzbar', async () => {
  const f = setup(), caller = {uid:'manager',email_verified:true};
  for (const input of [{operation:'list'},{operation:'list',schemaVersion:2},save(),save({schemaVersion:2})])
    await assert.rejects(f.api.handle(caller,input),{code:'client_update_required'});
  assert.equal(f.writes.length,0);
  await assert.rejects(f.api.handle(caller,{operation:'self',schemaVersion:2}),{code:'invalid_request'});
  const own = await f.api.handle({uid:'member'},{operation:'self'});
  assert.deepEqual(Object.keys(own.permissions).sort(),[...Object.keys(empty()),'musicUse','musicManage','libraryAuthority'].sort());
  assert.equal(own.permissions.djBroadcast,false);
  assert.deepEqual(own,await f.call({operation:'self'},{uid:'member'}));
});
test('homepageEdit folgt beim Speichern genau den sechs Seitenrechten und erscheint nicht in der Liste', async () => {
  const f = setup();
  const pages = Object.fromEntries(Object.values(PAGE_KEYS).map(key=>[key,true]));
  await f.call(save({permissions:{...empty(),...pages}}));
  assert.equal(f.docs.get('accountPermissions/member').permissions.homepageEdit,true);
  await f.call(save({expectedRevision:1,expectedNameRevision:1,permissions:{...empty(),...pages,pageTeamEdit:false}}));
  const stored = f.docs.get('accountPermissions/member').permissions;
  assert.equal(stored.homepageEdit,false); assert.equal(stored.pageStartEdit,true); assert.equal(stored.pageTeamEdit,false);
  const row = (await f.call({operation:'list'})).accounts.find(row=>row.uid==='member');
  assert.equal(Object.hasOwn(row.permissions,'homepageEdit'),false);
});

test('Alle E-Mail-Konten einschließlich unzugeordneter und gesperrter Konten bleiben auffindbar', async () => {
  const f = setup(), result = await f.call({ operation: 'list' });
  assert.equal(result.accounts.length, 3);
  assert.ok(result.accounts.some(user => user.uid === 'member' && user.revision === 0));
  assert.ok(result.accounts.some(user => user.uid === 'disabled' && user.accountDisabled));
  assert.equal(result.accounts.some(user => user.uid === 'anonymous'), false);
});
test('Einzelfreigaben und behauptete Verwaltungs-Claims vergeben keine Rechte', async () => {
  const f = setup();
  f.docs.set('accountPermissions/member', { version: 1, enabled: true, revision: 1, permissions: { ...empty(), homepageEdit: true, teamProfilesEdit: true, chartsManage: true } });
  for (const operation of ['list', 'save', 'history', 'setName']) {
    const input = operation === 'save' ? save() : operation === 'setName' ? { operation, uid: 'manager', name: 'fremd', expectedNameRevision: 0 } : { operation, ...(operation === 'history' ? { uid: 'manager' } : {}) };
    await assert.rejects(f.call(input, { uid: 'member', email_verified: true, role: 'admin' }), error => error.status === 403);
  }
  assert.equal(f.writes.length, 0);
});
test('Unbestätigte Verwaltung und fehlende Konfiguration bleiben gesperrt', async () => {
  const f = setup();
  await assert.rejects(f.call(save(), { uid: 'manager', email_verified: false }), error => error.status === 403);
  f.docs.delete('permissionManagement/config');
  await assert.rejects(f.call(save()), error => error.status === 403);
});
test('Rechte, privater Name und Änderungsbeleg werden gemeinsam atomar gespeichert', async () => {
  const f = setup();
  assert.deepEqual(await f.call(save()), { saved: true, revision: 1 });
  assert.equal((await f.rights.get('member')).musicUse, true);
  assert.equal(f.docs.get('permissionManagement/private/accountNames/member').name, 'Interner Prüfkollege');
  assert.equal(Object.hasOwn(f.docs.get('accountPermissions/member'), 'displayName'), false);
  // Die frühere Anzeigekopie für installierte Altclients entfällt.
  assert.equal(f.writes.some(path => path.startsWith('musikredaktion_userProfiles/')), false);
  assert.equal(f.writes.filter(path => path.startsWith('accountPermissions/member/history/')).length, 1);
});
test('Veraltete Rechte oder Namen überschreiben keine neuere Änderung', async () => {
  const f = setup(); await f.call(save()); const writes = f.writes.length;
  await assert.rejects(f.call(save()), error => error.code === 'permissions_changed');
  await assert.rejects(f.call(save({ expectedRevision: 1 })), error => error.code === 'permissions_changed');
  assert.equal(f.writes.length, writes);
});
test('Unbekannte Rechte, Sammelrollen und feste Betreiberbefugnisse sind nicht vergebbar', async () => {
  const f = setup();
  for (const permissions of [{ ...empty(), execute: true }, {}, { ...empty(), musicManage: true },
    { ...empty(), radioManage: true }, { ...empty(), libraryAuthority: true }])
    await assert.rejects(f.call(save({ permissions })), error => error.code === 'invalid_permissions');
  await assert.rejects(f.call({ ...save(), ownerUid: 'member' }), error => error.code === 'invalid_permissions');
  assert.equal(f.writes.length, 0);
});
test('Eigener Verwaltungszugang und eindeutige Bibliotheksleitung bleiben geschützt', async () => {
  const f = setup();
  await assert.rejects(f.call(save({ uid: 'manager', expectedRevision: 1, enabled: false })), error => error.code === 'owner_protected');
  await assert.rejects(f.call(save({ permissions: { ...empty(), musicPublish: true, libraryAuthority: true } })), error => error.code === 'invalid_permissions');
  assert.equal(f.writes.length, 0);
});
test('Inhaberkonto zeigt alle aktuellen Fachrechte und kann sie nicht entziehen', async () => {
  const f=setup(),caller={uid:'manager',email_verified:true};
  const owner=(await f.api.handle(caller,{operation:'list',schemaVersion:3})).accounts.find(row=>row.isOwner);
  assert.ok(Object.keys(owner.permissions).length>0);
  assert.ok(Object.values(owner.permissions).every(Boolean));
  await assert.rejects(f.api.handle(caller,{operation:'save',schemaVersion:3,uid:'manager',expectedRevision:1,expectedNameRevision:0,
    enabled:true,displayName:'',permissions:Object.fromEntries(Object.keys(owner.permissions).map(key=>[key,false]))}),{code:'owner_protected'});
  assert.equal(f.writes.length,0);
});
test('Kontozuordnungen sind nur für die bestätigte Verwaltung über die Schnittstelle erreichbar', async () => {
  const f=setup(), caller={uid:'manager',email_verified:true};
  const normalizedNick='testdj',revision='link-revision';
  f.docs.set('editorialTeam/current',{profiles:[{id:'team-profile',nick:'Teammitglied'}]});
  f.docs.set('djKnuddelsLinks/member',{nick:'TestDJ',normalizedNick,revision});
  f.docs.set('djKnuddelsNickIndex/'+createHash('sha256').update(normalizedNick).digest('hex'),{uid:'member',revision});
  const own=await f.api.handle(caller,{operation:'getEditorialBinding',uid:'member'});
  assert.equal(own.profiles[0].id,'team-profile');
  await assert.rejects(f.api.handle({uid:'member',email_verified:true},{operation:'getEditorialBinding',uid:'member'}),{code:'permission_denied'});
  assert.equal((await f.api.handle(caller,{operation:'setEditorialBinding',uid:'member',profileId:'team-profile',expectedRevision:0})).saved,true);
});
test('Pausieren und Entziehen wirkt beim nächsten Rechteabruf ohne alte Rollenrückfälle', async () => {
  const f = setup(); await f.call(save());
  await f.call(save({ expectedRevision: 1, expectedNameRevision: 1, enabled: false }));
  assert.equal((await f.rights.get('member')).musicUse, false);
  f.docs.set('musikredaktion_userProfiles/member', { role: 'editor', libraryOwner: true });
  assert.equal((await f.rights.get('member')).musicManage, false);
});
test('Private Kontonamen werden nie über den eigenen Leser eines anderen Kontos ausgegeben', async () => {
  const f = setup();
  await f.call({ operation: 'setName', uid: 'member', name: 'Privater Testname', expectedNameRevision: 0 });
  const own = await f.call({ operation: 'self' }, { uid: 'member' });
  assert.equal(own.canManagePermissions, false);
  assert.equal(JSON.stringify(own).includes('Privater Testname'), false);
  assert.equal(f.docs.has('accountPermissions/member'), false, 'Beschriftung allein vergibt keine Rechte');
  const list = await f.call({ operation: 'list' });
  assert.equal(list.accounts.find(row => row.uid === 'member').displayName, 'Privater Testname');
});
test('Ein pausierter Arbeitszugang behält seine Auswahl und wird ohne Neuvergabe derselben Rechte fortgesetzt', async () => {
  const f = setup(); await f.call(save());
  await f.call(save({ expectedRevision: 1, expectedNameRevision: 1, enabled: false }));
  const paused = (await f.call({ operation: 'list' })).accounts.find(row => row.uid === 'member');
  assert.equal(paused.enabled, false); assert.equal(paused.permissions.musicPublish, true);
  assert.equal((await f.call({ operation: 'self' }, { uid: 'member' })).permissions.musicUse, false);
  await f.call(save({ expectedRevision: 2, expectedNameRevision: 1, enabled: true, permissions: paused.permissions }));
  assert.equal((await f.rights.get('member')).musicUse, true);
});
test('Leere private Beschriftung bleibt als Revision erhalten und wird nicht aus lokalen Altdateien wiederhergestellt', async () => {
  const f = setup();
  await f.call({ operation: 'setName', uid: 'member', name: 'Altname', expectedNameRevision: 0 });
  await f.call({ operation: 'setName', uid: 'member', name: '', expectedNameRevision: 1 });
  const result = await f.call({ operation: 'list' });
  const row = result.accounts.find(row => row.uid === 'member');
  assert.equal(row.displayName, ''); assert.equal(row.nameRevision, 2);
  await assert.rejects(f.call({ operation: 'setName', uid: 'member', name: 'Veraltet', expectedNameRevision: 0 }), error => error.code === 'permissions_changed');
});
