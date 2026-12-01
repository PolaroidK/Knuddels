// Startet MischWerk ausschließlich mit der gemeinsamen Emulator-Laufzeit.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawn } = require('node:child_process');
const project = path.resolve(__dirname, '..');
const emulator = path.resolve(__dirname, '../../../../emulator/project/Emulator');
function setupEmulator() {
  if (!fs.existsSync(path.join(emulator, 'server.js'))) throw new Error('Die gemeinsame Emulator-Laufzeit fehlt.');
  try { require.resolve('express', { paths: [emulator] }); }
  catch { throw new Error('Bitte npm ci --ignore-scripts --prefix project/emulator/project/Emulator im Repository-Stamm ausführen.'); }
  return true;
}
function launchConfiguration(environment = process.env) {
  setupEmulator();
  return {
    executable: process.execPath,
    arguments: [path.join(emulator, 'server.js'), path.resolve(environment.MISCHWERK_TEST_UPLOAD || path.join(project, 'app'))],
    options: { cwd: project, windowsHide: true, stdio: 'inherit', env: {
      ...environment,
      EMULATOR_RUNTIME_DATA_ROOT: environment.EMULATOR_RUNTIME_DATA_ROOT || path.join(os.tmpdir(), 'MischWerk-UserAppEmulator', 'daten'),
      EMULATOR_REPORTS_DIR: environment.EMULATOR_REPORTS_DIR || path.join(os.tmpdir(), 'MischWerk-UserAppEmulator', 'berichte'),
      EMULATOR_SKIP_LOCAL_DELIVERY: '1', EMULATOR_APP_PROFILE: 'mischwerk', EMULATOR_HOST: '127.0.0.1',
      EMULATOR_ALLOWED_DOMAINS: '', PORT: environment.MISCHWERK_EMULATOR_PORT || environment.PORT || '3105'
    } }
  };
}
function start() {
  const configuration = launchConfiguration();
  execFileSync(process.execPath, [path.join(__dirname, 'build/backend.cjs')], { cwd: project, stdio: 'inherit', windowsHide: true });
  const child = spawn(configuration.executable, configuration.arguments, configuration.options);
  child.once('error', error => { console.error('Emulator konnte nicht starten: ' + error.message); process.exitCode = 1; });
  child.once('exit', code => { process.exitCode = code === null ? 1 : code; });
  return child;
}
if (require.main === module) {
  try { if (process.argv.includes('--setup')) { setupEmulator(); console.log('Gemeinsame Emulator-Laufzeit ist bereit.'); } else start(); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { launchConfiguration, setupEmulator, start };
