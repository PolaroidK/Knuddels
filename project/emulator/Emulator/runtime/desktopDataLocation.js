const fs = require('fs');
const path = require('path');

// Programmdatenordner im gemeinsamen Kennungsraum de.solvex.<name> (gleich build.appId in package.json).
// Bis Version 1.1 lagen Registrierungen, Einstellungen, Protokoll, Profile und App-Daten unter
// %LOCALAPPDATA%\KnuddelsEmulator; dieser Ordner wird beim ersten Start einmalig übernommen.
const DATA_DIRECTORY_NAME = 'de.solvex.userappemulator';
const LEGACY_DATA_DIRECTORY_NAME = 'KnuddelsEmulator';

function resolveLocalAppData(localAppData) {
    return localAppData || process.env.LOCALAPPDATA || path.join(require('os').homedir(), 'AppData', 'Local');
}

function getDesktopDataRoot(localAppData) {
    return path.join(resolveLocalAppData(localAppData), DATA_DIRECTORY_NAME);
}

function getLegacyDesktopDataRoot(localAppData) {
    return path.join(resolveLocalAppData(localAppData), LEGACY_DATA_DIRECTORY_NAME);
}

function isRealDirectory(target) {
    try { return fs.lstatSync(target).isDirectory(); } catch (_) { return false; }
}

function isMissingOrEmptyDirectory(target) {
    if (!fs.existsSync(target)) return true;
    return isRealDirectory(target) && fs.readdirSync(target).length === 0;
}

/**
 * Übernimmt den bisherigen Datenordner, solange der neue Ort fehlt oder leer ist.
 * Zuerst wird der Ordner atomar umbenannt (gleiches Laufwerk). Gelingt das nicht, etwa weil eine
 * ältere Instanz noch Dateien geöffnet hat, wird vollständig in einen Zwischenordner kopiert, dieser
 * atomar an den neuen Ort umbenannt und erst danach der alte Ordner entfernt. Ein fehlgeschlagenes
 * Entfernen lässt die alten Daten liegen; der neue Ort ist dann bereits vollständig.
 * Liefert { status: 'none' | 'present' | 'moved' | 'copied', cleanupError? }.
 */
function migrateLegacyDesktopData(localAppData, fileSystem = fs) {
    const target = getDesktopDataRoot(localAppData);
    const legacy = getLegacyDesktopDataRoot(localAppData);
    if (!isRealDirectory(legacy)) return { status: 'none' };
    if (!isMissingOrEmptyDirectory(target)) return { status: 'present' };
    if (fs.existsSync(target)) fs.rmdirSync(target);
    try {
        fileSystem.renameSync(legacy, target);
        return { status: 'moved' };
    } catch (_) {
        // Weiter mit Kopie; eine parallel gestartete Instanz kann die Übernahme schon erledigt haben.
        if (!isMissingOrEmptyDirectory(target)) return { status: 'present' };
    }
    const staging = target + '.uebernahme-' + process.pid;
    try {
        fs.rmSync(staging, { recursive: true, force: true });
        fileSystem.cpSync(legacy, staging, { recursive: true, errorOnExist: true, force: false, verbatimSymlinks: true });
        if (fs.existsSync(target)) fs.rmdirSync(target);
        fileSystem.renameSync(staging, target);
    } catch (error) {
        try { fs.rmSync(staging, { recursive: true, force: true }); } catch (_) { /* Zwischenstand bleibt liegen. */ }
        if (!isMissingOrEmptyDirectory(target)) return { status: 'present' };
        throw error;
    }
    try {
        fileSystem.rmSync(legacy, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
        return { status: 'copied' };
    } catch (error) {
        return { status: 'copied', cleanupError: error };
    }
}

module.exports = { DATA_DIRECTORY_NAME, LEGACY_DATA_DIRECTORY_NAME, getDesktopDataRoot, getLegacyDesktopDataRoot, migrateLegacyDesktopData };
