'use strict';
// Startet die gemeinsame Emulator-Laufzeit (Bereich emulator) mit dem gebauten FTP-Kandidaten einer UserApp.
// Aufruf aus der Bereichswurzel nach npm run build: node ../tools/userapp-start-emulator.cjs <bereich>
// Ist der FTP-Kandidat in emulator.apps.json registriert, startet der Emulator den Alias (fester Port, Profil);
// Laufzeitdaten und Berichte liegen unter build/<bereich>/; ein externer Browser wird nie geöffnet.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { areaPaths } = require('./testing/paths.cjs');

function emulatorLaunch(area, { root } = {}) {
  const { areaRoot, buildRoot, distRoot, emulatorRoot } = areaPaths(area, root ? { root } : {});
  const server = path.join(emulatorRoot, 'server.js');
  if (!fs.existsSync(server)) throw new Error(`Emulator-Laufzeit fehlt: ${server} (Bereich project/emulator im selben Repository).`);
  if (!fs.existsSync(path.join(emulatorRoot, 'node_modules'))) {
    throw new Error('Emulator-Abhängigkeiten fehlen: npm ci --ignore-scripts --prefix project/emulator/Emulator');
  }
  if (!fs.existsSync(distRoot)) throw new Error(`FTP-Kandidat fehlt: build/${area}/dist (vorher npm run build).`);
  const registry = JSON.parse(fs.readFileSync(path.join(emulatorRoot, 'emulator.apps.json'), 'utf8'));
  const registered = (registry.apps || []).find(app => path.resolve(emulatorRoot, app.path) === distRoot);
  return {
    server, app: registered ? registered.alias : distRoot, cwd: areaRoot,
    env: {
      EMULATOR_RUNTIME_DATA_ROOT: path.join(buildRoot, 'emulator-data'),
      EMULATOR_REPORTS_DIR: path.join(buildRoot, 'emulator-reports'),
      EMULATOR_NO_BROWSER: '1',
      EMULATOR_HOST: '127.0.0.1',
    },
  };
}

if (require.main === module) {
  try {
    const launch = emulatorLaunch(process.argv[2]);
    fs.mkdirSync(launch.env.EMULATOR_RUNTIME_DATA_ROOT, { recursive: true });
    const child = spawn(process.execPath, [launch.server, launch.app], {
      cwd: launch.cwd, stdio: 'inherit', env: { ...process.env, ...launch.env },
    });
    child.on('error', error => { console.error('Lokaler Emulator startet nicht: ' + error.message); process.exitCode = 1; });
    child.on('exit', code => { process.exitCode = code ?? 1; });
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { emulatorLaunch };
