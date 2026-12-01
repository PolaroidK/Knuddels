'use strict';
const fs = require('node:fs'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..'), work = path.join(root, '../../build/android-radio/studio-operator-guard');
fs.mkdirSync(work, { recursive: true });
const config = path.join(work, 'firebase.json');
fs.writeFileSync(config, JSON.stringify({ firestore: { rules: path.join(root, 'project/firebase/firestore.rules'),
  indexes: path.join(root, 'project/firebase/firestore.indexes.json') }, emulators: {
  firestore: { host: '127.0.0.1', port: 18380, websocketPort: 9154 }, auth: { host: '127.0.0.1', port: 19319 },
  hub: { host: '127.0.0.1', port: 4430 }, logging: { host: '127.0.0.1', port: 4530 }, ui: { enabled: false }, singleProjectMode: true } }, null, 2));
const child = spawnSync(process.execPath, [require.resolve('firebase-tools/lib/bin/firebase.js'), 'emulators:exec', '--only', 'auth,firestore',
  '--project', 'demo-studio-operator-guard', '--config', config,
  'node --test --test-concurrency=1 ' + JSON.stringify(path.join(__dirname, 'studio-operator.test.cjs'))],
{ cwd: work, stdio: 'inherit', timeout: 120000 });
if (child.error) process.stderr.write('Operator-Schutzprüfung konnte nicht abgeschlossen werden.\n');
process.exitCode = child.status ?? 1;
