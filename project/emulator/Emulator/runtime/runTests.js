const { spawnSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const tests = [
    'project-layout.test.js', 'third-party-licenses.test.js', 'watch-dist.test.js',
    'age-verification.test.js', 'user-roles.test.js', 'rhino-pruefung.test.js',
    'client-platform.test.js', 'app-registry.test.js', 'server-mime.test.js', 'desktop-startup.test.js', 'desktop-data-migration.test.js',
    'compatibility.test.js', 'persistence-features.test.js', 'runtime-features.test.js', 'economy-features.test.js',
    'external-server-access.test.js', 'compatibility-http.test.js', 'client-compatibility.test.js', 'no-external-browser.test.js', 'vm-intrinsics.test.js'
];
// Die OnlyMen-Fachregression läuft nur gegen einen bewusst gewählten lokalen App-Build.
if (process.env.EMULATOR_ONLYMEN_APP_DIR) tests.unshift('onlymen-corrections.test.js');
const environment = Object.assign({}, process.env, { EMULATOR_SOFTWARE_GL: '1' });
console.log('Automatisierte Tests: Software-Rendering (SwiftShader) via EMULATOR_SOFTWARE_GL=1 aktiv.');
for (const test of tests) {
    const result = spawnSync(process.execPath, [path.join(__dirname, '..', 'test', test)], { stdio: 'inherit', env: environment });
    if (result.status !== 0) process.exit(result.status || 1);
}
