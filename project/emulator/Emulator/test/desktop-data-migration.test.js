// Übernahme des bisherigen Datenordners %LOCALAPPDATA%\KnuddelsEmulator nach de.solvex.userappemulator.
// Arbeitet ausschließlich mit temporären LocalAppData-Ordnern.
const { removePath } = require('../runtime/removePath');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const packageJson = require('../package.json');
const { DATA_DIRECTORY_NAME, getDesktopDataRoot, getLegacyDesktopDataRoot, migrateLegacyDesktopData } = require('../runtime/desktopDataLocation');
const { getUserRegistryPath } = require('../runtime/emulatorApps');

assert.strictEqual(DATA_DIRECTORY_NAME, packageJson.build.appId, 'Datenordner und appId folgen derselben Kennung.');

function withLocalAppData(run) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emulator-data-migration-'));
    try { run(root); } finally { removePath(root, { recursive: true, force: true }); }
}

function writeLegacy(root) {
    const legacy = getLegacyDesktopDataRoot(root);
    fs.mkdirSync(path.join(legacy, 'profil-probe'), { recursive: true });
    fs.mkdirSync(path.join(legacy, 'app-data', 'Probe'), { recursive: true });
    fs.writeFileSync(path.join(legacy, 'registered-apps.json'), '{"apps":[]}');
    fs.writeFileSync(path.join(legacy, 'desktop-settings.json'), '{"lastApp":"probe"}');
    fs.writeFileSync(path.join(legacy, 'app-data', 'Probe', 'stand.json'), '{"punkte":7}');
    return legacy;
}

function assertMigrated(root) {
    const target = getDesktopDataRoot(root);
    assert.strictEqual(fs.readFileSync(path.join(target, 'desktop-settings.json'), 'utf8'), '{"lastApp":"probe"}');
    assert.strictEqual(fs.readFileSync(path.join(target, 'app-data', 'Probe', 'stand.json'), 'utf8'), '{"punkte":7}');
    assert(fs.existsSync(path.join(target, 'profil-probe')));
    assert.strictEqual(getUserRegistryPath(root), path.join(target, 'registered-apps.json'));
    assert(fs.existsSync(getUserRegistryPath(root)));
}

// Ohne Altbestand geschieht nichts.
withLocalAppData(root => {
    assert.deepStrictEqual(migrateLegacyDesktopData(root), { status: 'none' });
    assert(!fs.existsSync(getDesktopDataRoot(root)));
});

// Regelfall: atomares Umbenennen, alter Ordner ist danach weg.
withLocalAppData(root => {
    const legacy = writeLegacy(root);
    assert.strictEqual(migrateLegacyDesktopData(root).status, 'moved');
    assertMigrated(root);
    assert(!fs.existsSync(legacy));
    assert.strictEqual(migrateLegacyDesktopData(root).status, 'none', 'Ein zweiter Start übernimmt nichts erneut.');
});

// Ein leerer neuer Ordner gilt als noch nicht belegt.
withLocalAppData(root => {
    writeLegacy(root);
    fs.mkdirSync(getDesktopDataRoot(root));
    assert.strictEqual(migrateLegacyDesktopData(root).status, 'moved');
    assertMigrated(root);
});

// Belegter neuer Ort: nichts überschreiben, Altbestand unverändert lassen.
withLocalAppData(root => {
    const legacy = writeLegacy(root);
    fs.mkdirSync(getDesktopDataRoot(root));
    fs.writeFileSync(path.join(getDesktopDataRoot(root), 'desktop-settings.json'), '{"lastApp":"neu"}');
    assert.strictEqual(migrateLegacyDesktopData(root).status, 'present');
    assert.strictEqual(fs.readFileSync(path.join(getDesktopDataRoot(root), 'desktop-settings.json'), 'utf8'), '{"lastApp":"neu"}');
    assert(fs.existsSync(path.join(legacy, 'registered-apps.json')));
});

// Umbenennen gesperrt (z. B. ältere Instanz läuft): vollständige Kopie, danach Entfernen des alten Ordners.
withLocalAppData(root => {
    const legacy = writeLegacy(root);
    const lockedRename = Object.assign({}, fs, { renameSync(from, to) { if (from === legacy) throw Object.assign(new Error('gesperrt'), { code: 'EPERM' }); return fs.renameSync(from, to); } });
    assert.deepStrictEqual(migrateLegacyDesktopData(root, lockedRename), { status: 'copied' });
    assertMigrated(root);
    assert(!fs.existsSync(legacy));
    assert.deepStrictEqual(fs.readdirSync(root), [DATA_DIRECTORY_NAME], 'Kein Zwischenordner bleibt zurück.');
});

// Kopie scheitert: neuer Ort bleibt leer, Altbestand vollständig erhalten, Fehler wird gemeldet.
withLocalAppData(root => {
    const legacy = writeLegacy(root);
    const broken = Object.assign({}, fs, {
        renameSync() { throw Object.assign(new Error('gesperrt'), { code: 'EPERM' }); },
        cpSync(from, to, options) { fs.cpSync(from, to, options); throw Object.assign(new Error('Speicher voll'), { code: 'ENOSPC' }); }
    });
    assert.throws(() => migrateLegacyDesktopData(root, broken), /Speicher voll/);
    assert(!fs.existsSync(getDesktopDataRoot(root)));
    assert.deepStrictEqual(fs.readdirSync(root), ['KnuddelsEmulator'], 'Der Zwischenordner wird entfernt.');
    assert.strictEqual(fs.readFileSync(path.join(legacy, 'app-data', 'Probe', 'stand.json'), 'utf8'), '{"punkte":7}');
});

// Entfernen des alten Ordners scheitert: neue Daten sind vollständig, der Fehler wird nur gemeldet.
withLocalAppData(root => {
    const legacy = writeLegacy(root);
    const stuck = Object.assign({}, fs, {
        renameSync(from, to) { if (from === legacy) throw Object.assign(new Error('gesperrt'), { code: 'EPERM' }); return fs.renameSync(from, to); },
        rmSync() { throw Object.assign(new Error('belegt'), { code: 'EBUSY' }); }
    });
    const result = migrateLegacyDesktopData(root, stuck);
    assert.strictEqual(result.status, 'copied');
    assert.match(result.cleanupError.message, /belegt/);
    assertMigrated(root);
    assert(fs.existsSync(legacy));
});

console.log('Datenübernahme KnuddelsEmulator -> de.solvex.userappemulator geprüft.');
