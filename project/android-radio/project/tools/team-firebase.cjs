const fs = require('node:fs');
const path = require('node:path');
const { spawnSync, spawn } = require('node:child_process');
const { createRequire } = require('node:module');
const root = path.resolve(__dirname, '../..');
const work = path.join(root, '../../build/android-radio/team-firebase');
const projectId = 'demo-radio-mischwerk-team';
const bucket = projectId + '.appspot.com';
const ports = { auth: 19109, firestore: 18109, functions: 15101, storage: 19199 };

function prepare() {
  fs.mkdirSync(work, { recursive: true });
  const config = path.join(work, 'firebase.json');
  fs.writeFileSync(config, JSON.stringify({
    functions: [
      { source: path.relative(work, path.join(root, 'project/firebase/functions')).split(path.sep).join('/'), codebase: 'default' },
      { source: path.relative(work, path.join(root, 'project/firebase/functions-read')).split(path.sep).join('/'), codebase: 'station-read' },
    ],
    firestore: { rules: path.join(root, 'project/firebase/firestore.rules') },
    storage: { rules: path.join(root, 'project/firebase/storage.rules') },
    emulators: {
      ...Object.fromEntries(Object.entries(ports).map(([name, port]) => [name, { host: '127.0.0.1', port }])),
      hub: { host: '127.0.0.1', port: 14409 }, logging: { host: '127.0.0.1', port: 14509 },
      ui: { enabled: false }, singleProjectMode: true,
    },
  }, null, 2));
  return config;
}

async function seed() {
  // Feste Demo-Ziele: Dieses Werkzeug kann keine produktiven Konten verändern.
  process.env.GCLOUD_PROJECT = projectId;
  process.env.FIREBASE_AUTH_EMULATOR_HOST = `127.0.0.1:${ports.auth}`;
  process.env.FIRESTORE_EMULATOR_HOST = `127.0.0.1:${ports.firestore}`;
  process.env.FIREBASE_STORAGE_EMULATOR_HOST = `127.0.0.1:${ports.storage}`;
  const req = createRequire(path.join(root, 'project/firebase/functions/package.json'));
  const { initializeApp, deleteApp } = req('firebase-admin/app');
  const { getAuth } = req('firebase-admin/auth');
  const { getFirestore } = req('firebase-admin/firestore');
  const app = initializeApp({ projectId, storageBucket: bucket }, 'seed-team-emulator');
  try {
    for (const [uid, email, emailVerified] of [
      ['test-admin', 'admin@example.invalid', true],
      ['test-scheduleEditor', 'sendeplan@example.invalid', true],
      ['outside-allowlist', 'fremd@example.invalid', true],
    ]) {
      const data = { email, emailVerified, password: 'Vorschau123!' };
      try { await getAuth(app).getUser(uid); await getAuth(app).updateUser(uid, data); }
      catch (error) {
        if (error.code !== 'auth/user-not-found') throw error;
        await getAuth(app).createUser({ uid, ...data });
      }
    }
    for (const [uid, permissions] of [['test-admin',{homepageEdit:true,teamProfilesEdit:true,chartsManage:true,scheduleEdit:true}],['test-scheduleEditor',{scheduleEdit:true}]])
      await getFirestore(app).doc('accountPermissions/'+uid).set({version:1,revision:1,enabled:true,ownerProtected:uid==='test-admin',permissions});
    await getFirestore(app).doc('permissionManagement/config').set({version:1,ownerUid:'test-admin'});
  } finally { await deleteApp(app); }
}

function emulator(mode, script, state) {
  const config = prepare();
  const cli = require.resolve('firebase-tools/lib/bin/firebase.js');
  const args = [cli, mode, '--only', 'auth,firestore,functions,storage', '--project', projectId, '--config', config];
  if (state) {
    if (fs.existsSync(path.join(state, 'firebase-export-metadata.json'))) args.push('--import', state);
    args.push('--export-on-exit', state);
  }
  if (script) args.push(`"${process.execPath}" "${path.join(__dirname, 'test-team-firebase.cjs')}" ${script}`);
  return spawnSync(process.execPath, args, { cwd: work, stdio: 'inherit',
    env: { ...process.env, GCLOUD_PROJECT: projectId, FIREBASE_CLI_DISABLE_UPDATE_CHECK: 'true' },
    ...(mode === 'emulators:exec' ? { timeout: 240_000 } : {}) });
}

async function ensureWeb() {
  const url='http://127.0.0.1:18765/preview/';
  const expected=fs.readFileSync(path.join(root,'project/firebase/hosting/preview/index.html'),'utf8');
  let child;
  async function ready() {
    try {
      const response=await fetch(url,{signal:AbortSignal.timeout(1000)});
      if(await response.text()!==expected) throw new Error('Port 18765 gehört nicht dieser Homepage-Vorschau.');
      return true;
    } catch(error) {
      if(error.message.startsWith('Port 18765'))throw error;
      return false;
    }
  }
  if(!await ready()) {
    child=spawn(process.execPath,[path.join(__dirname,'serve-web.cjs')],{cwd:root,stdio:'ignore',windowsHide:true});
    for(let i=0;i<30;i++) { if(await ready())return child; await new Promise(resolve=>setTimeout(resolve,100)); }
    child.kill();throw new Error('Lokaler Webserver ist nicht erreichbar.');
  }
  return null;
}

if (require.main === module) (async () => {
  const action = process.argv[2];
  if (action === 'seed') { await seed(); console.log('Lokale Firebase-Testkonten vorbereitet.'); return; }
  if (action === 'prepare') { console.log(prepare()); return; }
  if (action === 'start') {
    const result = emulator('emulators:start', null, path.join(work, 'preview-state'));
    process.exitCode = result.status ?? 1; return;
  }
  if (action !== 'test') throw new Error('Aufruf: node project/tools/team-firebase.cjs prepare|seed|start|test');
  const server=await ensureWeb();
  const state = path.join(work, 'check-state-' + Date.now());
  try {
  for (const phase of ['test', 'restart']) {
    const result = emulator('emulators:exec', phase, state);
    if (result.error) throw result.error;
    if (result.status !== 0) { process.exitCode = result.status ?? 1; return; }
  }
  } finally { server?.kill(); }
})().catch(error => { console.error(error.message); process.exitCode = 1; });

module.exports = { seed, projectId, bucket, ports, root, work };
