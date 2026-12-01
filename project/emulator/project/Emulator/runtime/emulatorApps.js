const fs = require('fs');
const path = require('path');

const DEFAULT_REGISTRY_PATH = path.join(__dirname, '..', 'emulator.apps.json');

function getUserRegistryPath(localAppData) {
    const root = localAppData || process.env.LOCALAPPDATA || path.join(require('os').homedir(), 'AppData', 'Local');
    return path.join(root, 'KnuddelsEmulator', 'registered-apps.json');
}

function loadAppRegistry(registryPath = DEFAULT_REGISTRY_PATH) {
    const absolutePath = path.resolve(registryPath);
    const parsed = JSON.parse(fs.readFileSync(absolutePath, 'utf8'));
    if (!parsed || !Array.isArray(parsed.apps)) {
        throw new Error('emulator.apps.json benötigt ein Array "apps".');
    }

    // Relative Pfade gelten ab der Registry-Datei; im Monorepo zeigen die eingebauten
    // Einträge auf die jeweiligen Appstände. Ein Host-/Submodul-Abgleich findet nicht mehr statt.
    const registryDir = path.dirname(absolutePath);
    const aliases = new Map();
    const apps = parsed.apps.map(function(app) {
        if (!app || typeof app.name !== 'string' || typeof app.alias !== 'string' || typeof app.path !== 'string') {
            throw new Error('Jeder App-Eintrag benötigt name, alias und path.');
        }
        const entry = Object.freeze({
            name: app.name,
            alias: app.alias.toLowerCase(),
            aliases: (app.aliases || []).map(String).map(function(alias) { return alias.toLowerCase(); }),
            path: path.resolve(registryDir, app.path),
            packagedPath: typeof app.packagedPath === 'string' ? app.packagedPath : null,
            port: Number.isInteger(app.port) && app.port > 0 && app.port < 65536 ? app.port : null
        });
        [entry.alias].concat(entry.aliases).forEach(function(alias) {
            if (aliases.has(alias)) throw new Error('Alias doppelt vergeben: ' + alias);
            aliases.set(alias, entry);
        });
        return entry;
    });

    return Object.freeze({ path: absolutePath, apps: Object.freeze(apps), aliases: aliases });
}

function findRegisteredApp(registry, requestedApp) {
    if (!requestedApp) return null;
    return registry.aliases.get(String(requestedApp).toLowerCase()) || null;
}

function getMissingAppDirectories(registry) {
    return registry.apps.filter(function(app) { return !fs.existsSync(app.path); });
}

function loadUserApps(registryPath) {
    if (!fs.existsSync(registryPath)) return [];
    const parsed = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
    if (!parsed || !Array.isArray(parsed.apps)) throw new Error('Die benutzerdefinierte App-Registry benötigt ein Array "apps".');
    return parsed.apps;
}

function saveUserApps(registryPath, apps) {
    fs.mkdirSync(path.dirname(registryPath), { recursive: true });
    fs.writeFileSync(registryPath, JSON.stringify({ schemaVersion: 1, apps: apps }, null, 2), 'utf8');
}

function mergeAppRegistries(baseRegistry, userApps, registryPath = DEFAULT_REGISTRY_PATH) {
    const temporaryPath = path.join(path.dirname(registryPath), '.merged-emulator-apps.json');
    const definition = { schemaVersion: 1, apps: baseRegistry.apps.map(function(entry) {
        return { name: entry.name, alias: entry.alias, aliases: entry.aliases, path: entry.path, packagedPath: entry.packagedPath, port: entry.port, builtIn: true };
    }).concat(userApps.map(function(entry) { return Object.assign({}, entry, { builtIn: false }); })) };
    // Reuse the strict validation in loadAppRegistry without persisting the
    // temporary representation. Paths supplied by users are absolute already.
    const aliases = new Map();
    const apps = definition.apps.map(function(appEntry) {
        if (!appEntry.name || !appEntry.alias || !appEntry.path || !appEntry.port) throw new Error('Ungültiger registrierter App-Eintrag.');
        const entry = Object.freeze({ name: String(appEntry.name), alias: String(appEntry.alias).toLowerCase(), aliases: (appEntry.aliases || []).map(String).map(function(alias) { return alias.toLowerCase(); }), path: path.resolve(appEntry.path), packagedPath: appEntry.packagedPath || null, port: Number(appEntry.port), builtIn: appEntry.builtIn === true });
        [entry.alias].concat(entry.aliases).forEach(function(alias) {
            if (aliases.has(alias)) throw new Error('Alias doppelt vergeben: ' + alias);
            aliases.set(alias, entry);
        });
        return entry;
    });
    return Object.freeze({ path: temporaryPath, apps: Object.freeze(apps), aliases: aliases });
}

module.exports = { DEFAULT_REGISTRY_PATH, loadAppRegistry, findRegisteredApp, getMissingAppDirectories, getUserRegistryPath, loadUserApps, saveUserApps, mergeAppRegistries };
