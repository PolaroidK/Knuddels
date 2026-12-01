const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {createRequire} = require('node:module');
const assert = require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),work=path.join(root,'../../build/android-radio/listener-native');
const project='demo-radio-mischwerk-charts';
async function main(){
  assert.equal(process.versions.node.split('.')[0],'22');
  fs.mkdirSync(work,{recursive:true});
  if(process.argv.includes('--execute')){
    process.env.GCLOUD_PROJECT=project;process.env.FIREBASE_AUTH_EMULATOR_HOST='127.0.0.1:19209';process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:18209';
    const req=createRequire(path.join(root,'project/firebase/functions/package.json'));
    const {initializeApp,deleteApp}=req('firebase-admin/app');const {getAuth}=req('firebase-admin/auth');const {getFirestore,Timestamp}=req('firebase-admin/firestore');
    const app=initializeApp({projectId:project},'native-listener-host');const db=getFirestore(app);
    try{
      const now=Date.now();await db.doc('_testSongHistory/current').set({rows:Array.from({length:10},(_,i)=>({timestamp:Math.floor(now/1000)-60*(i+1),metadata:{song:`Beispielband - Titel ${i}`}}))});
      await require('./test-listener-android.cjs').check({auth:getAuth(app),db,Timestamp,work});
    }finally{await deleteApp(app);}
    return;
  }
  const config=path.join(work,'firebase.json');
  fs.writeFileSync(config,JSON.stringify({functions:[{source:path.relative(work,path.join(root,'project/firebase/functions')),codebase:'default'},
    {source:path.relative(work,path.join(root,'project/firebase/functions-read')),codebase:'station-read'}],firestore:{rules:path.join(root,'project/firebase/firestore.rules')},
    emulators:{auth:{host:'127.0.0.1',port:19209},firestore:{host:'127.0.0.1',port:18209},functions:{host:'127.0.0.1',port:15201},
      hub:{host:'127.0.0.1',port:14609},logging:{host:'127.0.0.1',port:14709},eventarc:{host:'127.0.0.1',port:19399},tasks:{host:'127.0.0.1',port:19599},ui:{enabled:false},singleProjectMode:true}},null,2));
  const cli=require.resolve('firebase-tools/lib/bin/firebase.js');
  const result=spawnSync(process.execPath,[cli,'emulators:exec','--only','auth,firestore,functions','--project',project,'--config',config,
    `"${process.execPath}" "${__filename}" --execute`],{cwd:work,stdio:'inherit',windowsHide:true,timeout:360_000});
  if(result.error)throw result.error;assert.equal(result.status,0,'Native Hörersitzungsprüfung fehlgeschlagen.');
}
main().catch(error=>{console.error(error.stack);process.exitCode=1;});
