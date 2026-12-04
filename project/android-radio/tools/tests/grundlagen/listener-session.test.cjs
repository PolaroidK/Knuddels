const TOOLS = require('node:path').resolve(__dirname, '../..');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const source = fs.readFileSync(require('node:path').join(TOOLS,'../firebase/hosting/preview/listener-session.js'),'utf8');
const modulePromise = import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
function fixture(user = null) {
  let created=0, removed=0, checked=0;
  const auth={currentUser:user,authStateReady:async()=>{}};
  const guest=()=>({uid:'guest',isAnonymous:true,getIdToken:async()=>{checked++;}});
  const options={auth,signInAnonymously:async()=>{created++;await new Promise(resolve=>setTimeout(resolve,10));auth.currentUser=guest();return{user:auth.currentUser};},
    signOut:async()=>{removed++;auth.currentUser=null;}};
  return {auth,options,guest,get created(){return created;},get removed(){return removed;},get checked(){return checked;}};
}
test('Initialisierung legt kein Konto an; parallele Wünsche und Stimmen teilen genau eine Anmeldung',async()=>{
  const {createListenerSession}=await modulePromise,f=fixture(),ensure=createListenerSession(f.options);
  assert.equal(f.created,0);assert.equal(f.checked,0);
  const users=await Promise.all(Array.from({length:40},ensure));
  assert.equal(f.created,1);assert.ok(users.every(u=>u===users[0]));
  await ensure();assert.equal(f.created,1);assert.equal(f.checked,1);
});
test('Wiederherstellung abwarten und nach einem Neustart dieselbe Gastkennung benutzen',async()=>{
  const {createListenerSession}=await modulePromise,f=fixture();
  f.auth.authStateReady=async()=>{await new Promise(resolve=>setTimeout(resolve,5));f.auth.currentUser=f.guest();};
  const restored=await createListenerSession(f.options)();assert.equal(restored.uid,'guest');assert.equal(f.created,0);
  await createListenerSession(f.options)();assert.equal(f.created,0);
});
test('E-Mail-Konten bleiben unverändert und werden nicht durch Gastkonten ersetzt',async()=>{
  const {createListenerSession}=await modulePromise,user={uid:'editor',isAnonymous:false},f=fixture(user);
  assert.equal(await createListenerSession(f.options)(),user);assert.equal(f.created,0);assert.equal(f.removed,0);
});
test('Bereinigte Gastkennung vor einer neuen Aktion ersetzen; Netzwerkfehler erhalten die Sitzung',async()=>{
  const {createListenerSession}=await modulePromise;
  for(const code of ['auth/user-not-found','auth/user-token-expired','auth/invalid-user-token','auth/network-request-failed']){
    const f=fixture({uid:'old',isAnonymous:true,getIdToken:async()=>{throw{code};}}),ensure=createListenerSession(f.options);
    if(code==='auth/network-request-failed'){await assert.rejects(ensure(),e=>e.code===code);assert.equal(f.created,0);assert.equal(f.removed,0);}
    else{assert.equal((await ensure()).uid,'guest');assert.equal(f.created,1);assert.equal(f.removed,1);}
  }
});
test('Fehlgeschlagene Anmeldung kann wiederholt werden, ohne eine zweite parallele Anmeldung zu starten',async()=>{
  const {createListenerSession}=await modulePromise,f=fixture();let fails=true;const original=f.options.signInAnonymously;
  f.options.signInAnonymously=async()=>{if(fails)throw new Error('Netzfehler');return original();};const ensure=createListenerSession(f.options);
  await assert.rejects(ensure());fails=false;await Promise.all([ensure(),ensure()]);assert.equal(f.created,1);
});
test('Zwei Browser-Tabs prüfen innerhalb derselben Sperre erneut auf die vorhandene Sitzung',async()=>{
  const {createListenerSession}=await modulePromise,f=fixture();let queue=Promise.resolve();
  f.options.runExclusive=action=>{const result=queue.then(action);queue=result.catch(()=>{});return result;};
  const first=createListenerSession(f.options),second=createListenerSession(f.options);await Promise.all([first(),second()]);assert.equal(f.created,1);
});
