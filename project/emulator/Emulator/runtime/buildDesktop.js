const fs = require('fs');
const path = require('path');

// Der Emulator liegt im Monorepo unter project/emulator/Emulator; temporäre
// Paketierung gehört nach build/emulator/ im Repository-Stamm. Beide Pfade werden
// relativ zur eigenen Skriptlage gebildet, nie relativ zum Aufrufverzeichnis.
function desktopBuildPaths(emulatorRoot) {
    const source = path.resolve(emulatorRoot);
    const areaRoot = path.resolve(source, '..');
    const repositoryRoot = path.resolve(areaRoot, '..', '..');
    if (path.basename(source) !== 'Emulator' || path.basename(areaRoot) !== 'emulator' ||
        path.basename(path.dirname(areaRoot)) !== 'project') {
        throw new Error('Windows-Installer ausschließlich aus project/emulator/Emulator bauen; App-Ordner sind kein Buildziel.');
    }
    const buildRoot = path.join(repositoryRoot, 'build', 'emulator');
    return { root: repositoryRoot, areaRoot, source, buildRoot, output: path.join(buildRoot, 'desktop-package') };
}

// Packt das Programmverzeichnis (win-unpacked) für den WiX-Installer installer/K-UserAppEmulator.Installer.wixproj;
// die MSI selbst baut ausschließlich dotnet build.
async function buildDesktop() {
    const paths = desktopBuildPaths(path.join(__dirname, '..'));
    const { removePath } = require('./removePath');
    fs.mkdirSync(paths.buildRoot, { recursive: true });
    removePath(paths.output, { root: paths.buildRoot });
    const { build, Platform, Arch } = require('electron-builder');
    await build({ projectDir: paths.source, targets: Platform.WINDOWS.createTarget(['dir'], Arch.x64), publish: 'never',
        config: { directories: { output: paths.output }, afterPack: require('./setWindowsIcon').default } });
    const metadata = require('../package.json');
    const executable = path.join(paths.output, 'win-unpacked', metadata.build.productName + '.exe');
    if (!fs.existsSync(executable) || !fs.statSync(executable).isFile()) throw new Error('Die Programm-EXE fehlt: ' + executable);
    // Keine Ablage unter <Dokumente>\Releases: die übernimmt ausschließlich Brieftaube aus dem GitHub-Release.
    console.log('Programmverzeichnis erstellt: ' + path.dirname(executable));
}

if (require.main === module) buildDesktop().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { desktopBuildPaths };
