'use strict';
// Startet eigene Auth- und Firestore-Emulatoren im Demoprojekt demo-studio-operator-guard und führt darin
// die Abnahmetests aus tests/abnahme/ aus.
const fs = require('node:fs'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..'), work = path.join(root, '../../build/android-radio/studio-operator-guard');
fs.mkdirSync(work, { recursive: true });
const config = path.join(work, 'firebase.json');
fs.writeFileSync(config, JSON.stringify({ firestore: { rules: path.join(root, 'firebase/firestore.rules'),
  indexes: path.join(root, 'firebase/firestore.indexes.json') }, emulators: {
  firestore: { host: '127.0.0.1', port: 18380, websocketPort: 9154 }, auth: { host: '127.0.0.1', port: 19319 },
  hub: { host: '127.0.0.1', port: 4430 }, logging: { host: '127.0.0.1', port: 4530 }, ui: { enabled: false }, singleProjectMode: true } }, null, 2));
const child = spawnSync(process.execPath, [require.resolve('firebase-tools/lib/bin/firebase.js'), 'emulators:exec', '--only', 'auth,firestore',
  '--project', 'demo-studio-operator-guard', '--config', config,
  // Abnahme (Stufe 4) über den gemeinsamen Testrunner im Werkzeugpaket; npm run test:acceptance übergibt den Aufruf.
  'cd ' + JSON.stringify(__dirname) + ' && ' + (process.argv[2] || 'node ../../tools/test-runner.mjs android-radio --stufe abnahme')],
{ cwd: work, stdio: 'inherit', timeout: 120000 });
if (child.error) process.stderr.write('Operator-Schutzprüfung konnte nicht abgeschlossen werden.\n');
process.exitCode = child.status ?? 1;
