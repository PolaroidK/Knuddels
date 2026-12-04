const { removePath } = require('../runtime/removePath');
const assert = require('assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { desktopBuildPaths } = require('../runtime/buildDesktop');
const { runtimeDataRoot } = require('../runtime/runtimePaths');
const { AppRunner } = require('../runtime/appRunner');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emulator-layout-'));
try {
    const main = path.join(root, 'Hauptprojekt mit Leerzeichen');
    const source = path.join(main, 'project', 'emulator', 'Emulator');
    fs.mkdirSync(source, { recursive: true });
    assert.equal(desktopBuildPaths(source).output, path.join(main, 'build', 'emulator', 'desktop-package'));
    assert.equal(desktopBuildPaths(source).root, main);
    for (const relative of ['project/Emulator', 'project/emulator/project/Emulator', 'project/tools/emulator', 'project/userapp/tools/userapp-emulator']) {
        const host = path.join(root, relative.replaceAll('/', '-'));
        const emulator = path.join(host, relative);
        fs.mkdirSync(emulator, { recursive: true });
        fs.mkdirSync(path.join(host, 'dist'));
        const sentinel = path.join(host, 'dist', 'main.js');
        fs.writeFileSync(sentinel, 'vorhandene FTP-App');
        assert.throws(() => desktopBuildPaths(emulator), /ausschließlich aus project\/emulator\/Emulator/);
        assert.equal(fs.readFileSync(sentinel, 'utf8'), 'vorhandene FTP-App');
        assert.deepEqual(fs.readdirSync(path.join(host, 'dist')), ['main.js']);
    }
    const selected = path.join(root, 'gewählte Daten');
    const old = path.join(root, 'alter Adaptername');
    assert.equal(runtimeDataRoot(selected, { EMULATOR_RUNTIME_DATA_ROOT: 'primary', KNUDDELS_EMULATOR_DATA_DIR: 'legacy' }), selected);
    assert.equal(runtimeDataRoot(null, { EMULATOR_RUNTIME_DATA_ROOT: selected, KNUDDELS_EMULATOR_DATA_DIR: old }), selected);
    assert.equal(runtimeDataRoot(null, { KNUDDELS_EMULATOR_DATA_DIR: old }), old);
    for (const appName of ['Erste App', 'Zweite App']) {
        const runner = new AppRunner(root, { appName }, { persistenceRoot: selected });
        runner.appPersistence.check = appName;
        runner._savePersistence('_app', runner.appPersistence);
        const again = new AppRunner(root, { appName }, { persistenceRoot: selected });
        assert.equal(again.appPersistence.check, appName);
        assert.ok(again.persistenceDir.startsWith(selected + path.sep));
    }
    assert.equal(fs.existsSync(old), false);
    console.log('Projektlayout, Buildausgabe unter build/emulator, geschützter FTP-Stand und getrennte Laufzeitdaten geprüft.');
} finally {
    assert.ok(path.resolve(root).startsWith(path.resolve(os.tmpdir()) + path.sep));
    removePath(root, { recursive: true, force: true });
}
