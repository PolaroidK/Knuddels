'use strict';
// Startet ein Prüfwerkzeug, das eigene Firebase-Emulatoren (mit Functions) auf festen eigenen Ports betreibt.
// Die Emulatorbezüge eines umgebenden Laufs (firebase emulators:exec) werden entfernt, damit das Werkzeug
// ausschließlich seine eigenen Dienste anspricht.
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const TOOLS = path.resolve(__dirname, '../..');
const SURROUNDING = ['FIREBASE_EMULATOR_HUB', 'FIRESTORE_EMULATOR_HOST', 'FIREBASE_AUTH_EMULATOR_HOST',
  'FIREBASE_STORAGE_EMULATOR_HOST', 'STORAGE_EMULATOR_HOST', 'GCLOUD_PROJECT', 'FIREBASE_CONFIG', 'GOOGLE_CLOUD_PROJECT'];

function runOwnEmulators(script, args = []) {
  const env = { ...process.env };
  for (const name of SURROUNDING) delete env[name];
  return spawnSync(process.execPath, [path.join(TOOLS, script), ...args], { cwd: TOOLS, env, stdio: 'inherit' });
}

module.exports = { runOwnEmulators };
