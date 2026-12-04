const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { createEditorialBindings } = require('../../../editorial-bindings');

function fixture() {
  const docs = new Map(), writes = [];
  const ref = path => ({ path, get: async () => snapshot(path) });
  const snapshot = path => ({ exists: docs.has(path), data: () => docs.get(path) });
  const db = { doc: ref, runTransaction: async action => {
    const changes = [];
    const tx = { get: async item => { assert.equal(changes.length, 0); return snapshot(item.path); },
      set: (item, data) => changes.push([item.path, data]), delete: item => changes.push([item.path, null]) };
    const result = await action(tx);
    for (const [path, data] of changes) { if (data === null) docs.delete(path); else docs.set(path, data); writes.push(path); }
    return result;
  } };
  const nick = 'TestDJ', normalizedNick = nick.toLowerCase(), revision = 'nick-revision';
  docs.set('editorialTeam/current', { profiles: [{id:'profile-one',nick:'Person Eins'}, {id:'profile-two',nick:'Person Zwei'}] });
  docs.set('djKnuddelsLinks/member', { nick, normalizedNick, revision });
  docs.set('djKnuddelsNickIndex/' + createHash('sha256').update(normalizedNick).digest('hex'), { uid:'member', revision });
  const api = createEditorialBindings({ db, auth:{ getUser: async uid => ({uid,email:'test@example.invalid'}) }, Timestamp:{now:()=>42}, isManager:async uid=>uid==='owner' });
  return { api, docs, writes, caller:{uid:'owner',email_verified:true}, input:{uid:'member',profileId:'profile-one',expectedRevision:0} };
}
test('Feste Zuordnung setzt ein vorhandenes Profil und den bestätigten Nick atomar', async () => {
  const f=fixture();
  const before=await f.api.get(f.caller,'member');
  assert.equal(before.revision,0);assert.equal(before.nick,'TestDJ');assert.equal(before.profiles.length,2);
  await assert.rejects(f.api.get({uid:'member',email_verified:true},'member'),{code:'permission_denied'});
  assert.deepEqual(await f.api.set(f.caller,f.input),{saved:true,revision:1});
  assert.equal(f.docs.get('editorialBindings/member').profileId,'profile-one');
  assert.equal(f.docs.get('editorialBindings/member').nick,'TestDJ');
  assert.equal(f.docs.get('editorialProfileOwners/profile-one').uid,'member');
  await f.api.set(f.caller,{...f.input,profileId:'profile-two',expectedRevision:1});
  assert.equal(f.docs.has('editorialProfileOwners/profile-one'),false);
  assert.equal(f.docs.get('editorialProfileOwners/profile-two').uid,'member');
});
test('Fremde Verwaltung, konkurrierende Zuordnung und veraltete Revision schreiben nichts', async () => {
  const f=fixture();
  await assert.rejects(f.api.set({uid:'member',email_verified:true},f.input),{code:'permission_denied'});
  f.docs.set('editorialProfileOwners/profile-one',{uid:'other',revision:1});
  await assert.rejects(f.api.set(f.caller,f.input),{code:'profile_assigned'});
  await assert.rejects(f.api.set(f.caller,{...f.input,expectedRevision:1}),{code:'binding_changed'});
  assert.equal(f.writes.length,0);
});
test('Unbestätigter oder neu zugeordneter Nick und unbekanntes Profil sind nicht verwendbar', async () => {
  const f=fixture();
  await assert.rejects(f.api.set(f.caller,{...f.input,profileId:'missing'}),{code:'profile_unavailable'});
  f.docs.set('djKnuddelsLinks/member',{nick:'AndererNick',normalizedNick:'anderernick',revision:'neu'});
  await assert.rejects(f.api.set(f.caller,f.input),{code:'nick_required'});
  assert.equal(f.writes.length,0);
});
test('Teamstand ohne profiles bietet keine Profile an und schreibt nichts', async () => {
  const f=fixture();
  f.docs.set('editorialTeam/current',{moderators:[{nick:'Person Eins'}]});
  assert.deepEqual((await f.api.get(f.caller,'member')).profiles,[]);
  await assert.rejects(f.api.set(f.caller,f.input),{code:'profile_unavailable'});
  assert.equal(f.writes.length,0);
});
