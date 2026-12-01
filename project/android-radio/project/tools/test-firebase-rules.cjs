const { mkdirSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const project = path.resolve(__dirname, '..');
const work = path.resolve(project, '../../../build/android-radio/firebase-rules');
mkdirSync(work, { recursive: true });
const config = path.join(work, 'firebase.json');
// Der Storage-Emulator verwendet os.tmpdir()/firebase/storage/blobs auch über
// Projektgrenzen hinweg. Eigene Ports allein isolieren parallele Prüfstände nicht.
const temporaryDirectory = path.join(work, 'temp');
mkdirSync(temporaryDirectory, { recursive: true });
writeFileSync(config, JSON.stringify({
  firestore: { rules: path.join(project, 'firebase/firestore.rules') },
  storage: { rules: path.join(project, 'firebase/storage.rules') },
  emulators: {
    firestore: { host: '127.0.0.1', port: 18080, websocketPort: 9151 },
    auth: { host: '127.0.0.1', port: 19099 },
    storage: { host: '127.0.0.1', port: 19199 },
    ui: { enabled: false }, singleProjectMode: true,
  },
}, null, 2));
const tests = ['firestore-rules.test.cjs', 'wish-return.test.cjs', 'shared-music.test.cjs', 'fingerprint-lookup.test.cjs']
  .map(name => JSON.stringify(path.join(project, 'firebase/rules-tests', name))).join(' ');
const cli = require.resolve('firebase-tools/lib/bin/firebase.js');
// Dieselbe Demo-Datenbank wird bewusst nur nacheinander verwendet.
const result = spawnSync(process.execPath, [cli, 'emulators:exec', '--only', 'auth,firestore,storage',
  '--project', 'demo-radio-mischwerk-rules', '--config', config,
  `node --test --test-concurrency=1 ${tests}`], {
  cwd: work, stdio: 'inherit', timeout: 240_000,
  env: { ...process.env, TEMP: temporaryDirectory, TMP: temporaryDirectory, TMPDIR: temporaryDirectory },
});
if (result.error) console.error(result.error.message);
process.exit(result.status ?? 1);
