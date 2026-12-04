// Startet ausschließlich die gemeinsame Emulator-Laufzeit des Repositorys mit OnlyMen.
const fs = require('node:fs');
const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');
const { areaPaths } = require('../../tools/testing/paths.cjs');
const { emulatorRoot: EMULATOR } = require('../../tools/userapp-paths.cjs');
const { areaRoot: AREA, buildRoot: BUILD, distRoot: DIST } = areaPaths('only-men');
const server = path.join(EMULATOR, 'server.js');
const { migrateLocal } = require('./migrate-local.cjs');
migrateLocal(path.join(AREA, '.local'), path.resolve(AREA, '..', '..', '.local', 'only-men'));
if (!fs.existsSync(server) || !fs.existsSync(path.join(EMULATOR, 'node_modules'))) {
  console.error('Emulator-Laufzeit fehlt oder ist nicht installiert: npm ci --ignore-scripts --prefix ' +
    path.relative(AREA, EMULATOR).split(path.sep).join('/') + ' (in der Bereichswurzel project/only-men ausführen).');
  process.exitCode = 1;
  return;
}
fs.mkdirSync(BUILD, { recursive: true });
execFileSync(process.execPath, [path.join(__dirname, 'buildDist.js')], { cwd: AREA, stdio: 'inherit' });
const child = spawn(process.execPath, [server, DIST], {
  cwd: AREA, stdio: 'inherit', env: {
    ...process.env,
    EMULATOR_RUNTIME_DATA_ROOT: path.join(BUILD, 'emulator-data'),
    EMULATOR_REPORTS_DIR: path.join(BUILD, 'emulator-reports'),
    EMULATOR_HOST: '127.0.0.1'
  }
});
child.on('error', error => { console.error('Emulator konnte nicht starten: ' + error.message); process.exitCode = 1; });
child.on('exit', code => { process.exitCode = code ?? 1; });
