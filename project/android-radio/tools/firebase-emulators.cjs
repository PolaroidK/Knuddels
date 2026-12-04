'use strict';
// Führt einen Testaufruf unter eigenen lokalen Firebase-Emulatoren (Auth, Firestore, Storage) mit den führenden
// Regeln und Indizes aus firebase/ aus. Aufruf aus dem Werkzeugpaket:
//   node firebase-emulators.cjs [--projekt demo-<name>] "<aufruf>"
// Standardprojekt ist demo-android-radio; die Betreiberabnahme verlangt ein Projekt demo-studio-operator-*.
// Unter den Emulatoren laufen die Testdateien des gemeinsamen Runners nacheinander (Baustein npm-tests).
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
let project = 'demo-android-radio';
const index = args.indexOf('--projekt');
if (index >= 0) { project = args[index + 1]; args.splice(index, 2); }
if (!/^demo-[a-z0-9-]+$/.test(project ?? '') || args.length !== 1) {
  console.error('Aufruf: node firebase-emulators.cjs [--projekt demo-<name>] "<aufruf>"');
  process.exit(1);
}

// Die Emulatoren brauchen Java 21; unter Windows genügt das mitgelieferte JDK von Android Studio.
const env = { ...process.env, FIREBASE_CLI_DISABLE_UPDATE_CHECK: 'true' };
if (process.platform === 'win32') {
  const java = path.join(process.env.ProgramFiles || 'C:/Program Files', 'Android', 'Android Studio', 'jbr');
  if (fs.existsSync(path.join(java, 'bin', 'java.exe'))) {
    env.JAVA_HOME = java;
    env.PATH = path.join(java, 'bin') + path.delimiter + (process.env.PATH || process.env.Path || '');
  }
}

const work = path.join(root, '../../build/android-radio/firebase-emulators', project);
// Der Storage-Emulator legt Blobs unter os.tmpdir() ab; ein eigener Ordner trennt parallele Prüfstände.
const temporary = path.join(work, 'temp');
fs.mkdirSync(temporary, { recursive: true });
const config = path.join(work, 'firebase.json');
fs.writeFileSync(config, JSON.stringify({
  firestore: { rules: path.join(root, 'firebase/firestore.rules'), indexes: path.join(root, 'firebase/firestore.indexes.json') },
  storage: { rules: path.join(root, 'firebase/storage.rules') },
  emulators: {
    firestore: { host: '127.0.0.1', port: 18380, websocketPort: 9154 }, auth: { host: '127.0.0.1', port: 19319 },
    storage: { host: '127.0.0.1', port: 19329 }, hub: { host: '127.0.0.1', port: 4430 }, logging: { host: '127.0.0.1', port: 4530 },
    ui: { enabled: false }, singleProjectMode: true,
  },
}, null, 2));

const child = spawnSync(process.execPath, [require.resolve('firebase-tools/lib/bin/firebase.js'), 'emulators:exec',
  '--only', 'auth,firestore,storage', '--project', project, '--config', config, `cd ${JSON.stringify(__dirname)} && ${args[0]}`],
{ cwd: work, stdio: 'inherit', env: { ...env, TEMP: temporary, TMP: temporary, TMPDIR: temporary } });
if (child.error) console.error('Firebase-Emulatoren konnten nicht gestartet werden: ' + child.error.message);
process.exitCode = child.status ?? 1;
