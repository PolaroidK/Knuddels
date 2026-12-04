'use strict';
const fs = require('node:fs'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const isolated = process.argv.includes('--isolated');
const nativeServe = process.argv.includes('--native-serve'), serve = process.argv.includes('--serve') || nativeServe;
if (nativeServe && isolated) throw Error('--native-serve und --isolated sind getrennte Umgebungen');
// Die Vertragstests selbst laufen als Funktionstests (tests/funktionen/regeln/) über npm run test:changed.
if (!serve) throw Error('Aufruf: node tools/test-studio-v2.cjs --serve [--isolated] | --native-serve; die Tests laufen über npm --prefix tools run test:changed.');
const root = path.resolve(__dirname, '..'), work = path.join(root, nativeServe ? '../../build/android-radio/studio-v2-native' : isolated ? '../../build/android-radio/studio-v2-isolated' : '../../build/android-radio/studio-v2');
const project = nativeServe ? 'demo-radio-native-v2' : isolated ? 'demo-radio-studio-v2-isolated' : 'demo-radio-mischwerk-rules';
fs.mkdirSync(work, { recursive: true });
const config = path.join(work, 'firebase.json');
fs.writeFileSync(config, JSON.stringify({ firestore: { rules: path.join(root, 'firebase/firestore.rules'),
  indexes: path.join(root, 'firebase/firestore.indexes.json') }, emulators: {
  firestore: { host: '127.0.0.1', port: nativeServe ? 18280 : isolated ? 18180 : 18080, websocketPort: nativeServe ? 9153 : isolated ? 9152 : 9151 },
  auth: { host: '127.0.0.1', port: nativeServe ? 19219 : isolated ? 19109 : 19099 },
  ...(nativeServe || isolated ? { hub: { host: '127.0.0.1', port: nativeServe ? 4420 : 4410 }, logging: { host: '127.0.0.1', port: nativeServe ? 4520 : 4510 } } : {}),
  ui: { enabled: false }, singleProjectMode: true } }, null, 2));
const cli = require.resolve('firebase-tools/lib/bin/firebase.js');
const command = 'node ' + JSON.stringify(path.join(__dirname, 'studio-v2-emulator-harness.cjs')) + ' --seed' + (nativeServe ? ' --legacy' : '');
const child = spawnSync(process.execPath, [cli, 'emulators:exec', '--only', 'auth,firestore', '--project', project, '--config', config, command],
  { cwd: work, stdio: 'inherit', env: { ...process.env, STUDIO_V2_FIXTURE_DIR: work,
    ...(nativeServe ? { STUDIO_V2_HARNESS_PORT: '15004' } : {}) } });
if (child.error) process.stderr.write(child.error.message + '\n');
process.exitCode = child.status ?? 1;
