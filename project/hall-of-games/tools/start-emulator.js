// Baut den geschützten FTP-Stand und startet ausschließlich die gemeinsame Emulator-Laufzeit.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawn } = require('node:child_process');
const { areaPaths } = require('../../tools/testing/paths.cjs');
const { emulatorRoot: EMULATOR_ROOT } = require('../../tools/userapp-paths.cjs');
const { areaRoot: AREA_ROOT, buildRoot: BUILD_ROOT } = areaPaths('hall-of-games');

execFileSync(process.execPath, [path.join(__dirname, 'build-dist.js')], { cwd: AREA_ROOT, stdio: 'inherit' });
const server = path.join(EMULATOR_ROOT, 'server.js');
if (!fs.existsSync(server)) {
  console.error('Emulator-Laufzeit fehlt: ' + server + ' (Bereich project/emulator im selben Repository).');
  process.exit(1);
}
if (!fs.existsSync(path.join(EMULATOR_ROOT, 'node_modules'))) {
  console.error('Emulator-Abhängigkeiten fehlen: npm ci --ignore-scripts --prefix project/emulator/Emulator');
  process.exit(1);
}
fs.mkdirSync(BUILD_ROOT, { recursive: true });
const child = spawn(process.execPath, [server, path.join(BUILD_ROOT, 'dist')], {
  cwd: AREA_ROOT, stdio: 'inherit', env: {
    ...process.env,
    EMULATOR_RUNTIME_DATA_ROOT: path.join(BUILD_ROOT, 'emulator-data'),
    EMULATOR_REPORTS_DIR: path.join(BUILD_ROOT, 'emulator-reports'),
    EMULATOR_APP_PROFILE: 'hall-of-games',
    EMULATOR_NO_BROWSER: '1', EMULATOR_HOST: '127.0.0.1'
  }
});
child.on('error', error => { console.error('Lokaler Emulator startet nicht: ' + error.message); process.exitCode = 1; });
child.on('exit', code => { process.exitCode = code ?? 1; });
