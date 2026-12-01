// Gemeinsamer Rundlauf: bestätigte redaktionelle Callables und bereits geöffnete native Android-Ansicht.
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const { spawn, spawnSync, execFileSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../..');
const work = path.join(root, '../../build/android-radio/android-content-firebase');
const projectId = 'demo-radio-mischwerk-team';
const ports = { auth: 19219, firestore: 18219, functions: 15219, storage: 19299 };
const adb = path.join(process.env.LOCALAPPDATA, 'Android/Sdk/platform-tools/adb.exe');
const serial = 'emulator-5582';
const remote = '/sdcard/Android/data/de.solvex.radiomischwerk/files/android-content-roundtrip.json';
const req = createRequire(path.join(root, 'project/firebase/functions/package.json'));
const toolsReq = createRequire(path.join(root, 'project/tools/package.json'));
const { PAGE_IDS, DEFAULT_PAGES } = require('../firebase/functions/content-contract');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
function android(...args) { return execFileSync(adb, ['-s', serial, ...args], { windowsHide: true, encoding: 'utf8', stdio: ['ignore','pipe','pipe'], timeout: 15_000 }); }
function mailbox() { try { return JSON.parse(android('shell','cat',remote)); } catch { return {}; } }
function signal(phase, pageId) {
  const file = path.join(work, 'ack.json'); fs.writeFileSync(file, JSON.stringify({ phase, pageId }));
  android('push', file, remote);
}
async function wait(phase, pageId, running) {
  const until = Date.now() + 70_000;
  while (Date.now() < until) {
    if (running.finished) throw new Error('Android-Prüfung vorzeitig beendet: ' + running.output.slice(-6000));
    const value = mailbox(); if (value.phase === phase && value.pageId === pageId) return;
    await delay(100);
  }
  throw new Error('Android-Signal fehlt: ' + phase + '/' + pageId + '\n' + running.output.slice(-6000));
}
async function execute() {
  process.env.GCLOUD_PROJECT = projectId;
  process.env.FIREBASE_AUTH_EMULATOR_HOST = `127.0.0.1:${ports.auth}`;
  process.env.FIRESTORE_EMULATOR_HOST = `127.0.0.1:${ports.firestore}`;
  const { initializeApp, deleteApp } = req('firebase-admin/app');
  const { getAuth } = req('firebase-admin/auth');
  const { getFirestore, Timestamp } = req('firebase-admin/firestore');
  const app = initializeApp({ projectId }, 'android-content-writer');
  const db = getFirestore(app);
  const measurements = [];
  let running;
  try {
    await getAuth(app).createUser({ uid: 'test-admin', email: 'admin@example.invalid', emailVerified: true, password: 'Vorschau123!' });
    const auth = await fetch(`http://127.0.0.1:${ports.auth}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=emulator-only`,
      {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'admin@example.invalid',password:'Vorschau123!',returnSecureToken:true})});
    assert.equal(auth.status,200); const token = (await auth.json()).idToken;
    const appCheck = Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url') + '.' +
      Buffer.from(JSON.stringify({sub:'android-content-emulator',app_id:'android-content-emulator',iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+3600})).toString('base64url') + '.';
    async function call(name, data) {
      const response = await fetch(`http://127.0.0.1:${ports.functions}/${projectId}/europe-west3/${name}`, {
        method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token,'X-Firebase-AppCheck':appCheck},
        body:JSON.stringify({data}),signal:AbortSignal.timeout(25_000)});
      const result = await response.json(); assert.equal(response.status,200,JSON.stringify(result.error)); return result.result;
    }
    await db.doc('station/current').set({wishboxOpen:true,onAir:false,updatedAt:Timestamp.now(),serverTime:Timestamp.now(),moderatorNick:'Teststudio',topic:'Synthetisches Programm'});
    android('shell','rm','-f',remote);
    const child = spawn(adb,['-s',serial,'shell','am','instrument','-w','-r','-e','class',
      'de.solvex.radiomischwerk.FirebaseContentRoundTripTest','-e','androidContentEmulator','true',
      'de.solvex.radiomischwerk.test/de.solvex.radiomischwerk.PlaybackTestRunner'],{windowsHide:true});
    running={child,output:'',finished:false};
    child.stdout.on('data', chunk=>running.output+=chunk);child.stderr.on('data',chunk=>running.output+=chunk);
    child.on('close',()=>running.finished=true);
    async function change(id, write, ready='ready', image=false) {
      await wait(ready,id,running); await write(); const confirmedAt=Date.now(); signal('published',id);
      await wait('observed',id,running); const elapsed=Date.now()-confirmedAt;
      if(id!=='offline'&&!image) assert.ok(elapsed<5000,`Aktualisierung ${id}: ${elapsed} ms`);
      measurements.push({id,confirmedToNativeObservationMillis:elapsed,withinFiveSeconds:elapsed<5000,
        ...(image?{nativeSourceToVisibleImageMillis:mailbox().nativeSourceToVisibleImageMillis}: {})});
      signal('continue',id); console.log(`Android ${id}: ${elapsed} ms nach bestätigter Änderung sichtbar.`);
    }
    for(const id of PAGE_IDS) await change(id,async()=>{
      const saved=await call('savePageContent',{commandId:randomUUID(),pageId:id,expectedRevision:0,
        content:{schemaVersion:1,...DEFAULT_PAGES[id],heading:'Android · '+id,intro:'Absatz eins.\n\nAbsatz zwei.'}});
      assert.equal(saved.saved,true);
    });
    await change('closed',()=>db.doc('station/current').update({wishboxOpen:false,updatedAt:Timestamp.now(),serverTime:Timestamp.now()}));
    const content={version:1,blocks:[{type:'paragraph',runs:[{text:'Formatierte Vorstellung',strong:true,em:true}]},
      {type:'bulletList',items:[{runs:[{text:'Musik'}]}]}]};
    await change('team-profile',async()=>{
      const saved=await call('submitModeratorChange',{commandId:randomUUID(),operation:'saveProfile',expectedRevision:0,
        profile:{id:'native-test-profile',nick:'Emulatorprofil',functions:['Moderator','Technik'],gender:'female',about:'Formatierte Vorstellung\nMusik',aboutContent:content,music:'Pop',photo:''}});
      assert.equal(saved.state,'applied');
    });
    for(const [id,color] of [['photo-red',{r:255,g:0,b:0}],['photo-blue',{r:0,g:0,b:255}],['photo-remove',null]]) {
      await change(id,async()=>{
        const team=await call('getPublicTeam',{});
        const photo=color?'data:image/png;base64,'+(await req('sharp')({create:{width:8,height:8,channels:3,background:color}}).png().toBuffer()).toString('base64'):'';
        assert.equal((await call('submitModeratorChange',{commandId:randomUUID(),operation:'saveProfile',expectedRevision:team.profileRevision,
          profile:{...team.profiles[0],photo}})).state,'applied');
      },'ready',true);
    }
    await change('team-delete',async()=>{
      const team=await call('getPublicTeam',{});
      assert.equal((await call('submitModeratorChange',{commandId:randomUUID(),operation:'removeProfile',expectedRevision:team.profileRevision,profileId:'native-test-profile'})).state,'applied');
    });
    await change('offline',async()=>{
      assert.equal((await call('savePageContent',{commandId:randomUUID(),pageId:'team',expectedRevision:1,
        content:{schemaVersion:1,heading:'Android nach Wiederverbindung',intro:'Der bestätigte Inhalt bleibt offline erhalten.'}})).saved,true);
    },'offline');
    const deadline=Date.now()+30_000;while(!running.finished&&Date.now()<deadline)await delay(100);
    fs.writeFileSync(path.join(work,'instrumentation.log'),running.output);
    assert.match(running.output,/OK \(1 test\)/);assert.doesNotMatch(running.output,/FAILURES/);
    fs.writeFileSync(path.join(work,'measurements.json'),JSON.stringify({projectId,serial,ports,measurements,realContentsModified:false},null,2));
    console.log('Gemeinsamer Android-/Firebase-Rundlauf bestanden.');
  } finally { if(running&&!running.finished)running.child.kill();await deleteApp(app); }
}
function main() {
  assert.equal(Number(process.versions.node.split('.')[0]),22,'Der Firebase-/Android-Rundlauf benötigt Node.js 22 wie die Functions-Laufzeit.');
  fs.mkdirSync(work,{recursive:true});
  if(process.argv.includes('--execute'))return execute();
  const config=path.join(work,'firebase.json');
  fs.writeFileSync(config,JSON.stringify({functions:[
    {source:path.relative(work,path.join(root,'project/firebase/functions')).split(path.sep).join('/'),codebase:'default'},
    {source:path.relative(work,path.join(root,'project/firebase/functions-read')).split(path.sep).join('/'),codebase:'station-read'}],
    firestore:{rules:path.join(root,'project/firebase/firestore.rules')},storage:{rules:path.join(root,'project/firebase/storage.rules')},
    emulators:{...Object.fromEntries(Object.entries(ports).map(([name,port])=>[name,{host:'127.0.0.1',port}])),
      hub:{host:'127.0.0.1',port:14419},logging:{host:'127.0.0.1',port:14519},ui:{enabled:false},singleProjectMode:true}},null,2));
  const cli=toolsReq.resolve('firebase-tools/lib/bin/firebase.js');
  const result=spawnSync(process.execPath,[cli,'emulators:exec','--only','auth,firestore,functions,storage','--project',projectId,'--config',config,
    `"${process.execPath}" "${__filename}" --execute`],{cwd:work,stdio:'inherit',windowsHide:true,timeout:360_000,
    env:{...process.env,FIREBASE_CLI_DISABLE_UPDATE_CHECK:'true'}});
  if(result.error)throw result.error;assert.equal(result.status,0,'Firebase-/Android-Rundlauf fehlgeschlagen');
}
Promise.resolve().then(main).catch(error=>{console.error(error.message);process.exitCode=1;});
