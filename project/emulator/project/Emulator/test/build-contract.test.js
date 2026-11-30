const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { recyclePath } = require('../runtime/recycle');
const { desktopBuildPaths } = require('../runtime/buildDesktop');

test('Papierkorb behandelt Dateien und Verzeichnisse, schützt Wurzel, Nachbarn und Links', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emulator-recycle-'));
    try {
        assert.throws(() => recyclePath(root, { root }), /außerhalb/);
        assert.throws(() => recyclePath(root + '-fremd', { root }), /außerhalb/);
        const folder = path.join(root, 'Prüfung mit Leerzeichen');
        fs.mkdirSync(folder);
        fs.writeFileSync(path.join(folder, 'probe.txt'), 'synthetisch');
        const linked = path.join(root, 'verknuepft');
        fs.symlinkSync(folder, linked, process.platform === 'win32' ? 'junction' : 'dir');
        assert.throws(() => recyclePath(path.join(linked, 'probe.txt'), { root }), /Verknüpfungen/);
        fs.unlinkSync(linked);
        recyclePath(path.join(folder, 'probe.txt'), { root });
        assert.equal(fs.existsSync(path.join(folder, 'probe.txt')), false);
        recyclePath(folder, { root });
        assert.equal(fs.existsSync(folder), false);
    } finally { recyclePath(root); }
});

test('Windows-Paketierung schreibt ausschließlich unter build/emulator des Repository-Stamms', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emulator-build-guard-'));
    try {
        const source = path.join(root, 'project', 'emulator', 'project', 'Emulator');
        fs.mkdirSync(source, { recursive: true });
        const paths = desktopBuildPaths(source);
        assert.equal(paths.buildRoot, path.join(root, 'build', 'emulator'));
        assert.equal(paths.output, path.join(root, 'build', 'emulator', 'desktop-package'));
        assert.equal(paths.areaRoot, path.join(root, 'project', 'emulator'));
        assert.throws(() => desktopBuildPaths(path.join(root, 'project', 'tools', 'emulator')), /ausschließlich aus/);
        assert.equal(fs.existsSync(path.join(root, 'dist')), false);
        assert.equal(fs.existsSync(path.join(root, 'project', 'emulator', 'dist')), false);
    } finally { recyclePath(root); }
});
