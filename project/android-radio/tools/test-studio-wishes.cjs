'use strict';
// Hält eine eigene Auth-/Firestore-Demoumgebung mit drei Wunschaktionen für die gemeinsame Studio-Integration bereit.
const fs = require('node:fs'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const serve = process.argv.includes('--serve');
// Die Wunschprüfung selbst läuft als Funktionstest (tests/funktionen/regeln/) über npm run test:changed.
if (!serve) throw Error('Aufruf: node tools/test-studio-wishes.cjs --serve; die Tests laufen über npm --prefix tools run test:changed.');
const root = path.resolve(__dirname, '..'), work = path.join(root, '../../build/android-radio/studio-wishes-three-integration');
const project = 'demo-radio-wishes-three';
fs.mkdirSync(work, { recursive: true });
const config = path.join(work, 'firebase.json');
fs.writeFileSync(config, JSON.stringify({ firestore: { rules: path.join(root, 'firebase/firestore.rules'), indexes: path.join(root, 'firebase/firestore.indexes.json') }, emulators: {
  firestore: { host: '127.0.0.1', port: 18480, websocketPort: 9155 },
  auth: { host: '127.0.0.1', port: 19419 }, hub: { host: '127.0.0.1', port: 4440 },
  logging: { host: '127.0.0.1', port: 4540 }, ui: { enabled: false }, singleProjectMode: true } }, null, 2));
const command = 'node ' + JSON.stringify(path.join(__dirname, 'studio-v2-emulator-harness.cjs')) + ' --seed';
const child = spawnSync(process.execPath, [require.resolve('firebase-tools/lib/bin/firebase.js'), 'emulators:exec', '--only', 'auth,firestore',
  '--project', project, '--config', config, command], { cwd: work, stdio: 'inherit',
  env: { ...process.env, STUDIO_V2_HARNESS_PORT: '15005', STUDIO_V2_FIXTURE_DIR: work } });
if (child.error) process.stderr.write('Die Wunsch-Demoumgebung konnte nicht gestartet werden.\n');
process.exitCode = child.status ?? 1;
