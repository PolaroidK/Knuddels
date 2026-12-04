const {test}=require('node:test');
const assert=require('node:assert/strict');
const {unusedAnonymous,createListenerAccountCleanup}=require('../../../listener-account-cleanup');
const now=Date.parse('2026-11-13T12:00:00Z'),old=new Date(now-40*86400000).toISOString();
const guest=(uid='guest')=>({uid,disabled:false,providerData:[],metadata:{creationTime:old,lastSignInTime:old,lastRefreshTime:old}});
test('Nur alte ungenutzte reine Gastkonten sind Kandidaten; unbekannte oder echte Konten bleiben erhalten',()=>{
  assert.equal(unusedAnonymous(guest(),now-30*86400000),true);
  for(const change of [{email:'dj@example.invalid'},{phoneNumber:'+4900000'},{providerData:[{providerId:'google.com'}]},
    {customClaims:{admin:true}},{disabled:true},{tenantId:'tenant'},{multiFactor:{enrolledFactors:[{}]}},
    {metadata:{creationTime:old}},{metadata:{creationTime:old,lastSignInTime:old,lastRefreshTime:new Date(now).toISOString()}},
    {metadata:{creationTime:'invalid',lastSignInTime:old}}])assert.equal(unusedAnonymous({...guest(),...change},now-30*86400000),false);
});
function fixture(){
  const users=[guest('empty'),guest('wishes'),guest('votes'),{...guest('email'),email:'dj@example.invalid'},guest('became-active'),guest('linked'),guest('new-data')];
  const deleted=[],limits=[],checks=new Map();
  const auth={listUsers:async(_size,page)=>page?{users:users.slice(3)}:{users:users.slice(0,3),pageToken:'second'},
    getUser:async uid=>uid==='became-active'?{...guest(uid),metadata:{...guest().metadata,lastRefreshTime:new Date(now).toISOString()}}:
      uid==='linked'?{...guest(uid),email:'new@example.invalid'}:guest(uid),deleteUser:async uid=>deleted.push(uid)};
  const store={pruneExpired:async(_now,apply)=>apply?2:2,protectedUser:async uid=>{
    const count=(checks.get(uid)||0)+1;checks.set(uid,count);return ['wishes','votes'].includes(uid)||(uid==='new-data'&&count>1);
  },removeOldLimits:async uid=>limits.push(uid)};
  return{auth,store,deleted,limits};
}
test('Vorschau schreibt nichts; Wünsche, Stimmen, E-Mail und während des Laufs aktive Konten sind geschützt',async()=>{
  const f=fixture(),result=await createListenerAccountCleanup({...f,now:()=>now})();
  assert.equal(result.scanned,7);assert.equal(result.eligible,1);assert.equal(result.deleted,0);assert.deepEqual(f.deleted,[]);assert.deepEqual(f.limits,[]);
});
test('Erneute Prüfung vor Löschen und Paginierung; nur der leere Gast wird samt alten Limits entfernt',async()=>{
  const f=fixture(),result=await createListenerAccountCleanup({...f,now:()=>now})({apply:true});
  assert.equal(result.deleted,1);assert.deepEqual(f.deleted,['empty']);assert.deepEqual(f.limits,['empty']);assert.equal(result.expiredWishes,2);
});
test('Prüffehler brechen ab; unbekannte Nutzer oder Ausfälle werden nicht als leer behandelt',async()=>{
  const f=fixture();f.store.protectedUser=async()=>{throw new Error('Datenbank nicht erreichbar');};
  await assert.rejects(createListenerAccountCleanup({...f,now:()=>now})({apply:true}));assert.deepEqual(f.deleted,[]);
  await assert.rejects(createListenerAccountCleanup({...fixture(),now:()=>now})({minIdleDays:0}));
});
