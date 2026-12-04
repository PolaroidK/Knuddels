const path = require('path');
const { spawnSync } = require('child_process');
const { desktopBuildPaths } = require('./buildDesktop');
const paths = desktopBuildPaths(path.resolve(__dirname, '..'));
const executable = path.join(paths.output, 'win-unpacked', require('../package.json').build.productName + '.exe');
for (const file of ['runtime/buildDesktop.js', 'test/packaged-release.test.js', 'test/desktop-integration.test.js']) {
    const result = spawnSync(process.execPath, [path.join(paths.source, file)], {
        cwd: paths.root, stdio: 'inherit', windowsHide: true,
        env: { ...process.env, EMULATOR_TEST_EXECUTABLE: executable },
    });
    if (result.error) throw result.error;
    if (result.status !== 0) process.exit(result.status || 1);
}
console.log('Programmverzeichnis, Paketinhalt und tatsächlich gebaute Desktop-EXE erfolgreich geprüft; die MSI baut dotnet build.');
