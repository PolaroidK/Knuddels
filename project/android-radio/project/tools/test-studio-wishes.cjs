'use strict';
const fs = require('node:fs'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const serve = process.argv.includes('--serve');
const root = path.resolve(__dirname, '../..'), work = path.join(root, serve ? '../../build/android-radio/studio-wishes-three-integration' : '../../build/android-radio/studio-wishes-three-tests');
const project = serve ? 'demo-radio-wishes-three' : 'demo-radio-wishes-three-tests';
fs.mkdirSync(work, { recursive: true });
const config = path.join(work, 'firebase.json');
fs.writeFileSync(config, JSON.stringify({ firestore: { rules: path.join(root, 'project/firebase/firestore.rules'), indexes: path.join(root, 'project/firebase/firestore.indexes.json') }, emulators: {
  firestore: { host: '127.0.0.1', port: serve ? 18480 : 18580, websocketPort: serve ? 9155 : 9156 },
  auth: { host: '127.0.0.1', port: serve ? 19419 : 19519 }, hub: { host: '127.0.0.1', port: serve ? 4440 : 4450 },
  logging: { host: '127.0.0.1', port: serve ? 4540 : 4550 }, ui: { enabled: false }, singleProjectMode: true } }, null, 2));
const command = serve ? 'node ' + JSON.stringify(path.join(__dirname, 'studio-v2-emulator-harness.cjs')) + ' --seed'
  : 'node --test --test-concurrency=1 ' + JSON.stringify(path.join(root, 'project/firebase/rules-tests/studio-wishes-three.test.cjs'));
const child = spawnSync(process.execPath, [require.resolve('firebase-tools/lib/bin/firebase.js'), 'emulators:exec', '--only', 'auth,firestore',
  '--project', project, '--config', config, command], { cwd: work, stdio: 'inherit', timeout: serve ? undefined : 120000,
  env: { ...process.env, STUDIO_V2_HARNESS_PORT: '15005', STUDIO_V2_FIXTURE_DIR: work } });
if (child.error) process.stderr.write('Gezielte Wunschprüfung konnte nicht abgeschlossen werden.\n');
process.exitCode = child.status ?? 1;
