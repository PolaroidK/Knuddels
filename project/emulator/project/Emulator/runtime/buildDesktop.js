const fs = require('fs');
const path = require('path');

// Der Emulator liegt im Monorepo unter project/emulator/project/Emulator; temporäre
// Paketierung gehört nach build/emulator/ im Repository-Stamm. Beide Pfade werden
// relativ zur eigenen Skriptlage gebildet, nie relativ zum Aufrufverzeichnis.
function desktopBuildPaths(emulatorRoot) {
    const source = path.resolve(emulatorRoot);
    const areaRoot = path.resolve(source, '..', '..');
    const repositoryRoot = path.resolve(areaRoot, '..', '..');
    if (path.basename(source) !== 'Emulator' || path.basename(path.dirname(source)) !== 'project' ||
        path.basename(areaRoot) !== 'emulator' || path.basename(path.dirname(areaRoot)) !== 'project') {
        throw new Error('Windows-Installer ausschließlich aus project/emulator/project/Emulator bauen; App-Ordner sind kein Buildziel.');
    }
    const buildRoot = path.join(repositoryRoot, 'build', 'emulator');
    return { root: repositoryRoot, areaRoot, source, buildRoot, output: path.join(buildRoot, 'desktop-package') };
}

async function buildDesktop() {
    const paths = desktopBuildPaths(path.join(__dirname, '..'));
    const { removePath } = require('./removePath');
    fs.mkdirSync(paths.buildRoot, { recursive: true });
    removePath(paths.output, { root: paths.buildRoot });
    const { build, Platform, Arch } = require('electron-builder');
    const files = await build({ projectDir: paths.source, targets: Platform.WINDOWS.createTarget(['nsis'], Arch.x64), publish: 'never',
        config: { directories: { output: paths.output }, afterPack: require('./setWindowsIcon').default,
            nsis: { differentialPackage: false } } });
    const metadata = require('../package.json');
    const name = `${metadata.build.productName}-Setup-${metadata.displayVersion}.exe`;
    const setup = files.find(file => path.basename(file) === name);
    if (!setup || !fs.statSync(setup).isFile()) throw new Error('Die Setup-EXE fehlt.');
    if (process.env.EMULATOR_SKIP_DESKTOP_EXPORT !== '1' && process.env.EMULATOR_RELEASE_DIRECTORY) {
        const target = path.resolve(process.env.EMULATOR_RELEASE_DIRECTORY);
        if (target === paths.root || target === paths.areaRoot || target.startsWith(paths.areaRoot + path.sep)) throw new Error('Die zusätzliche Auslieferungsablage darf keine Projektquellen überschreiben.');
        fs.mkdirSync(target, { recursive: true });
        fs.copyFileSync(setup, path.join(target, name));
    }
    console.log('Windows-Setup erstellt: ' + setup);
}

if (require.main === module) buildDesktop().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { desktopBuildPaths };
