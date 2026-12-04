const { app, BrowserWindow, Menu, ipcMain, shell, dialog } = require('electron');
const { fork } = require('child_process');
const fs = require('fs');
const http = require('http');
const net = require('net');
const path = require('path');
const { loadAppRegistry, findRegisteredApp, getUserRegistryPath, loadUserApps, saveUserApps, mergeAppRegistries } = require('../runtime/emulatorApps');
const { getStartupPlan } = require('./startup');
const { watchDist } = require('../runtime/watchDist');
const { DATA_DIRECTORY_NAME, getDesktopDataRoot, migrateLegacyDesktopData } = require('../runtime/desktopDataLocation');
const packageMetadata = require('../package.json');

const emulatorRoot = path.resolve(__dirname, '..');
app.setName('K-UserAppEmulator');
// Gleiche AppUserModelID wie die Verknüpfungen des Installers (build.appId, gleich dem Datenordnernamen), damit Windows
// Fenster und Taskleiste zuordnet. Das gepackte package.json enthält keinen build-Abschnitt mehr.
app.setAppUserModelId(DATA_DIRECTORY_NAME);
app.setAboutPanelOptions({ applicationName: 'K-UserAppEmulator', applicationVersion: packageMetadata.displayVersion });
const localAppData = process.env.LOCALAPPDATA || path.join(app.getPath('home'), 'AppData', 'Local');
// Daten bis Version 1.1 (%LOCALAPPDATA%\KnuddelsEmulator) vor dem ersten Zugriff einmalig übernehmen. Scheitert die
// Übernahme, bleibt der alte Ordner unverändert und das Programm startet nicht mit leerem neuem Ort.
let dataMigration;
try {
    dataMigration = migrateLegacyDesktopData(localAppData);
} catch (error) {
    dialog.showErrorBox('K-UserAppEmulator konnte nicht starten', 'Die bisherigen Daten unter %LOCALAPPDATA%\\KnuddelsEmulator konnten nicht übernommen werden; sie bleiben unverändert.\n\n' + error.message);
    app.exit(1);
    return;
}
const desktopDataRoot = getDesktopDataRoot(localAppData);
const settingsPath = path.join(desktopDataRoot, 'desktop-settings.json');
const desktopLogPath = path.join(desktopDataRoot, 'desktop.log');
const capabilityReportPath = path.join(desktopDataRoot, 'reports');
const registryPath = path.join(emulatorRoot, 'emulator.apps.json');
const baseRegistry = loadAppRegistry(registryPath);
// The desktop application deliberately contains no fixed project paths or
// frozen app builds. Projects are registered as external dist folders, so
// every launch — development checkout and installed application alike — uses
// the current build on disk.
const effectiveBaseRegistry = { path: baseRegistry.path, apps: Object.freeze([]), aliases: new Map() };
const userRegistryPath = getUserRegistryPath(localAppData);
let userApps = [];
try { userApps = loadUserApps(userRegistryPath); } catch (error) { console.warn('Benutzerdefinierte App-Registry wird ignoriert:', error.message); }
let registry = mergeAppRegistries(effectiveBaseRegistry, userApps, registryPath);
const forcedSoftwareRendering = process.env.EMULATOR_SOFTWARE_GL === '1';
let settings = loadSettings();
let softwareRendering = forcedSoftwareRendering || process.argv.includes('--software-rendering') || settings.softwareRendering === true;
let mainWindow = null;
let serverChild = null;
let activeApp = null;
let activePlan = null;
let watcher = null;
let reloadTimer = null;
let switchingApp = false;
let reloadRequestedWhileSwitching = false;

function writeDesktopLog(message) {
    const line = '[' + new Date().toISOString() + '] ' + String(message).trimEnd() + '\n';
    try {
        fs.mkdirSync(desktopDataRoot, { recursive: true });
        fs.appendFileSync(desktopLogPath, line, 'utf8');
    } catch (_) { /* Logging must never prevent the emulator from starting. */ }
}

// All persistent Electron state lives below LocalAppData. Individual apps use
// their own persistent session partition so cookies and localStorage never mix.
app.setPath('userData', desktopDataRoot);
if (softwareRendering) app.disableHardwareAcceleration();

function loadSettings() {
    try { return JSON.parse(fs.readFileSync(settingsPath, 'utf8')); } catch (_) { return {}; }
}

function saveSettings() {
    fs.mkdirSync(desktopDataRoot, { recursive: true });
    fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2), 'utf8');
}

function appDirectory(appEntry) {
    return appEntry.path;
}

function nextAlias(directory) {
    const base = path.basename(directory).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'app';
    let alias = base;
    let suffix = 2;
    while (findRegisteredApp(registry, alias)) alias = base + '-' + suffix++;
    return alias;
}

function nextPort() {
    return registry.apps.reduce(function(maximum, entry) { return Math.max(maximum, entry.port || 3100); }, 3100) + 1;
}

function getDisplayName(directory) {
    const configPath = path.join(directory, 'app.config');
    try {
        const appNameLine = fs.readFileSync(configPath, 'utf8').split(/\r?\n/).find(function(line) { return /^\s*appName\s*=/.test(line); });
        if (appNameLine) return appNameLine.split('=').slice(1).join('=').trim();
    } catch (_) { /* app.config is optional */ }
    return path.basename(directory) === 'dist' ? path.basename(path.dirname(directory)) : path.basename(directory);
}

async function registerAdditionalApp(options) {
    const registerOptions = options || {};
    const selection = await dialog.showOpenDialog(mainWindow, { title: 'dist-Ordner einer Knuddels-App wählen', properties: ['openDirectory'] });
    if (selection.canceled || !selection.filePaths[0]) return null;
    const directory = selection.filePaths[0];
    if (!fs.existsSync(path.join(directory, 'main.js'))) throw new Error('Der gewählte Ordner enthält keine main.js und ist kein App-dist-Ordner.');
    const alias = nextAlias(directory);
    const entry = { name: getDisplayName(directory), alias: alias, path: directory, port: nextPort() };
    userApps.push(entry);
    saveUserApps(userRegistryPath, userApps);
    registry = mergeAppRegistries(effectiveBaseRegistry, userApps, registryPath);
    if (registerOptions.activate !== false) await switchApp(alias);
    return findRegisteredApp(registry, alias);
}

async function removeActiveAdditionalApp() {
    if (!activeApp || activeApp.builtIn) throw new Error('Mitgelieferte Apps können nicht entfernt werden; sie lassen sich nur ausblenden, wenn sie nicht installiert werden sollen.');
    const confirmation = await dialog.showMessageBox(mainWindow, {
        type: 'warning', buttons: ['Abbrechen', 'Aus Emulator entfernen'], defaultId: 0, cancelId: 0,
        message: `"${activeApp.name}" nur aus dem Emulator entfernen?`, detail: 'Die Projektdateien bleiben unverändert auf dem Datenträger.'
    });
    if (confirmation.response !== 1) return;
    userApps = userApps.filter(function(entry) { return String(entry.alias).toLowerCase() !== activeApp.alias; });
    saveUserApps(userRegistryPath, userApps);
    registry = mergeAppRegistries(effectiveBaseRegistry, userApps, registryPath);
    const fallback = registry.apps.find(function(entry) { return fs.existsSync(appDirectory(entry)); });
    if (fallback) await switchApp(fallback.alias);
    else {
        activeApp = null;
        delete settings.lastApp;
        saveSettings();
        await stopServer();
        mainWindow.loadURL('data:text/html,<h2>Keine App registriert</h2><p>Bitte über das Menü eine App registrieren.</p>');
        buildMenu();
    }
}

function windowOptions(plan) {
    const bounds = settings.windowBounds || { width: 1280, height: 860 };
    const offscreen = process.env.EMULATOR_TEST_OFFSCREEN === '1';
    return {
        width: Math.max(900, bounds.width || 1280), height: Math.max(650, bounds.height || 860),
        x: Number.isInteger(bounds.x) ? bounds.x : undefined,
        y: Number.isInteger(bounds.y) ? bounds.y : undefined,
        minWidth: 900, minHeight: 650, show: !offscreen,
        title: 'K-UserAppEmulator',
        icon: path.join(emulatorRoot, 'assets', 'emulator-icon.ico'),
        webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, partition: plan.partition, offscreen }
    };
}

function portIsAvailable(port) {
    return new Promise(function(resolve) {
        const probe = net.createServer();
        probe.once('error', function() { resolve(false); });
        probe.listen(port, '127.0.0.1', function() { probe.close(function() { resolve(true); }); });
    });
}

async function resolvePort(preferredPort) {
    for (let port = preferredPort; port < preferredPort + 100; port += 1) {
        if (await portIsAvailable(port)) return port;
    }
    throw new Error(`Kein freier Port im Bereich ${preferredPort}–${preferredPort + 99}.`);
}

function waitForServer(url, timeoutMs = 12000) {
    const deadline = Date.now() + timeoutMs;
    return new Promise(function(resolve, reject) {
        function attempt() {
            const request = http.get(url + '/emulator/runtime-info', function(response) {
                response.resume();
                if (response.statusCode === 200) return resolve();
                retry();
            });
            request.on('error', retry);
            request.setTimeout(700, function() { request.destroy(); retry(); });
        }
        function retry() {
            if (Date.now() >= deadline) return reject(new Error('Der Emulator-Server hat nicht rechtzeitig geantwortet.'));
            setTimeout(attempt, 150);
        }
        attempt();
    });
}

async function stopServer() {
    if (!serverChild) return;
    const child = serverChild;
    serverChild = null;
    await new Promise(function(resolve) {
        const timeout = setTimeout(resolve, 2500);
        child.once('exit', function() { clearTimeout(timeout); resolve(); });
        try { child.kill(); } catch (_) { clearTimeout(timeout); resolve(); }
    });
}

async function startServer(appEntry) {
    const directory = appDirectory(appEntry);
    if (!fs.existsSync(directory)) throw new Error(`App-Verzeichnis fehlt: ${directory}`);
    const plan = getStartupPlan(appEntry, localAppData);
    const port = await resolvePort(plan.port);
    if (port !== plan.port) console.warn(`Port ${plan.port} ist belegt; Desktop verwendet Port ${port}.`);
    activePlan = Object.assign({}, plan, { port: port });
    writeDesktopLog('Starte ' + appEntry.name + ' aus ' + directory + ' auf Port ' + port + '.');
    serverChild = fork(path.join(emulatorRoot, 'server.js'), [directory], {
        env: Object.assign({}, process.env, {
            PORT: String(port), EMULATOR_HOST: '127.0.0.1', EMULATOR_NO_BROWSER: '1',
            EMULATOR_APP_PROFILE: plan.alias,
            EMULATOR_RUNTIME_DATA_ROOT: plan.runtimeDataPath,
            EMULATOR_REPORTS_DIR: capabilityReportPath,
            EMULATOR_SOFTWARE_GL: softwareRendering ? '1' : '0'
        }),
        silent: true
    });
    serverChild.stdout.on('data', function(data) {
        process.stdout.write('[Emulator] ' + data);
        writeDesktopLog('[Server] ' + data);
    });
    serverChild.stderr.on('data', function(data) {
        process.stderr.write('[Emulator] ' + data);
        writeDesktopLog('[Server-Fehler] ' + data);
    });
    serverChild.once('exit', function(code, signal) {
        writeDesktopLog('Server beendet: Code ' + code + (signal ? ', Signal ' + signal : '') + '.');
        if (serverChild && code && mainWindow) mainWindow.webContents.send('desktop:server-error', `Der Emulator-Server wurde beendet (Code ${code}).`);
    });
    await waitForServer('http://127.0.0.1:' + port);
}

function createWindow() {
    mainWindow = new BrowserWindow(windowOptions(activePlan));
    mainWindow.on('close', function() { settings.windowBounds = mainWindow.getBounds(); saveSettings(); });
    mainWindow.webContents.on('before-input-event', function(event, input) {
        const reloadShortcut = input.type === 'keyDown' && (input.key === 'F5' || (input.control && String(input.key).toLowerCase() === 'r'));
        if (!reloadShortcut) return;
        event.preventDefault();
        restartActiveApp().catch(showDesktopError);
    });
    mainWindow.webContents.on('did-fail-load', function(event, errorCode, errorDescription, validatedURL) {
        const message = 'Emulator-Oberfläche konnte nicht geladen werden (' + errorCode + '): ' + errorDescription + ' – ' + validatedURL;
        writeDesktopLog(message);
        if (!mainWindow.isDestroyed()) mainWindow.loadURL('data:text/html,<h2>Emulator-Oberfläche konnte nicht geladen werden</h2><p>' + encodeURIComponent(message) + '</p><p>Details: ' + desktopLogPath.replace(/\\/g, '/') + '</p>');
    });
    mainWindow.webContents.on('render-process-gone', function(event, details) {
        writeDesktopLog('Renderer beendet: ' + JSON.stringify(details));
    });
    mainWindow.webContents.setWindowOpenHandler(function(details) {
        const target = new URL(details.url);
        if (target.origin === 'http://127.0.0.1:' + activePlan.port &&
            ['/emulator/capabilities.html', '/emulator/compatibility.html'].includes(target.pathname)) openCapabilities(details.url);
        return { action: 'deny' };
    });
    const emulatorUrl = 'http://127.0.0.1:' + activePlan.port + '/emulator/index.html';
    writeDesktopLog('Lade Emulator-Oberfläche: ' + emulatorUrl);
    mainWindow.loadURL(emulatorUrl).catch(function(error) { showDesktopError(error); });
}

async function restartActiveApp() {
    if (!activeApp || switchingApp) return;
    switchingApp = true;
    reloadRequestedWhileSwitching = false;
    try {
        // A plain renderer reload leaves the old UserApp runtime running. If
        // its dist build replaced an HTML file, the old session can then point
        // to a file that no longer exists. Restart both parts together.
        // Der Elternordner bleibt während des Neustarts beobachtet. Ein weiterer
        // vollständiger dist-Austausch darf in dieser Zeit nicht verloren gehen.
        await stopServer();
        await startServer(activeApp);
        if (!mainWindow || mainWindow.isDestroyed()) {
            createWindow();
        } else {
            const emulatorUrl = 'http://127.0.0.1:' + activePlan.port + '/emulator/index.html';
            writeDesktopLog('Lade Emulator-Oberfläche nach App-Neustart: ' + emulatorUrl);
            await mainWindow.loadURL(emulatorUrl);
        }
    } finally {
        switchingApp = false;
        configureWatcher();
        if (reloadRequestedWhileSwitching) {
            reloadRequestedWhileSwitching = false;
            scheduleActiveAppRestart();
        }
    }
}

async function switchApp(alias) {
    const appEntry = findRegisteredApp(registry, alias);
    if (!appEntry) throw new Error('Unbekannte App: ' + alias);
    if (activeApp && activeApp.alias === appEntry.alias) return;
    switchingApp = true;
    try {
        closeWatcher();
        if (mainWindow) { settings.windowBounds = mainWindow.getBounds(); mainWindow.destroy(); mainWindow = null; }
        await stopServer();
        activeApp = appEntry;
        settings.lastApp = appEntry.alias;
        saveSettings();
        await startServer(appEntry);
        writeDesktopLog('Server bereit; erstelle Emulator-Fenster.');
        createWindow();
        configureWatcher();
        buildMenu();
    } catch (error) {
        // Do not leave a partially started child process behind when startup
        // fails (for example because an app's runtime data cannot be opened).
        await stopServer();
        activeApp = null;
        throw error;
    } finally { switchingApp = false; }
}

function closeWatcher() {
    if (watcher) { watcher.close(); watcher = null; }
    if (reloadTimer) { clearTimeout(reloadTimer); reloadTimer = null; }
}

function scheduleActiveAppRestart() {
    if (switchingApp) { reloadRequestedWhileSwitching = true; return; }
    clearTimeout(reloadTimer);
    // Build tools often replace the whole www directory. Wait until their
    // write sequence has settled before starting the fresh runtime.
    reloadTimer = setTimeout(function() {
        reloadTimer = null;
        restartActiveApp().catch(showDesktopError);
    }, 1000);
}

function configureWatcher() {
    closeWatcher();
    if (settings.watchDist === false || !activeApp) return;
    watcher = watchDist(appDirectory(activeApp), scheduleActiveAppRestart, writeDesktopLog);
}

function openCapabilities(url) {
    if (!activePlan) return;
    const offscreen = process.env.EMULATOR_TEST_OFFSCREEN === '1';
    const reportWindow = new BrowserWindow({ width: 1120, height: 760, show: !offscreen, parent: mainWindow || undefined, icon: path.join(emulatorRoot, 'assets', 'emulator-icon.ico'), webPreferences: { contextIsolation: true, nodeIntegration: false, partition: activePlan.partition, offscreen } });
    reportWindow.loadURL(url || ('http://127.0.0.1:' + activePlan.port + '/emulator/capabilities.html'));
}

function restartForSoftwareRendering(enabled) {
    if (forcedSoftwareRendering && !enabled) return;
    settings.softwareRendering = enabled;
    saveSettings();
    const args = process.argv.slice(1).filter(function(arg) { return arg !== '--software-rendering'; });
    if (enabled) args.push('--software-rendering');
    app.relaunch({ args: args });
    app.exit(0);
}

function buildMenu() {
    const appItems = registry.apps.map(function(entry) {
    return { label: entry.name + (entry.builtIn ? '' : ' (registriert)'), type: 'radio', checked: !!activeApp && entry.alias === activeApp.alias, click: function() { switchApp(entry.alias).catch(showDesktopError); } };
    });
    const template = [{
        label: 'Emulator', submenu: [
            { label: 'App auswählen', submenu: appItems },
            { label: 'App registrieren…', click: function() { registerAdditionalApp().catch(showDesktopError); } },
            { label: 'Aktuelle registrierte App entfernen', enabled: !!activeApp && !activeApp.builtIn, click: function() { removeActiveAdditionalApp().catch(showDesktopError); } },
            { type: 'separator' },
            { label: 'App neu starten (Strg+R / F5)', accelerator: 'Ctrl+R', click: function() { restartActiveApp().catch(showDesktopError); } },
            { label: 'Automatisch bei dist-Änderungen laden', type: 'checkbox', checked: settings.watchDist !== false, click: function(item) { settings.watchDist = item.checked; saveSettings(); configureWatcher(); } },
            { type: 'separator' },
            { label: 'Software-Rendering (SwiftShader)', type: 'checkbox', checked: softwareRendering, enabled: !forcedSoftwareRendering, click: function(item) { restartForSoftwareRendering(item.checked); } },
            { type: 'separator' },
            { label: 'Fähigkeiten prüfen', click: function() { openCapabilities(); } },
            { label: 'Berichte-Ordner öffnen', click: function() { fs.mkdirSync(capabilityReportPath, { recursive: true }); shell.openPath(capabilityReportPath); } },
            { type: 'separator' }, { role: 'quit', label: 'Beenden' }
        ]
    }];
    Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function showDesktopError(error) {
    console.error(error);
    writeDesktopLog('Desktop-Fehler: ' + (error && error.stack ? error.stack : error));
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('desktop:server-error', error.message);
    else dialog.showErrorBox('K-UserAppEmulator konnte nicht starten', (error && error.message ? error.message : String(error)) + '\n\nDetails: ' + desktopLogPath);
}

const ownsSingleInstanceLock = app.requestSingleInstanceLock();
writeDesktopLog('Ein-Instanz-Sperre: ' + (ownsSingleInstanceLock ? 'erhalten' : 'bereits von anderer Instanz belegt') + '.');
if (!ownsSingleInstanceLock) app.quit();
app.on('second-instance', function() {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
});

ipcMain.handle('desktop:apps', function() { return registry.apps.map(function(entry) { return { name: entry.name, alias: entry.alias, port: entry.port, builtIn: entry.builtIn }; }); });
ipcMain.handle('desktop:active-app', function() { return activeApp ? { alias: activeApp.alias, softwareRendering: softwareRendering } : null; });
ipcMain.handle('desktop:switch-app', function(event, alias) { return switchApp(alias).then(function() { return { ok: true }; }); });
ipcMain.handle('desktop:open-capabilities', function() { openCapabilities(); });

app.whenReady().then(async function() {
    // A second invocation must only focus the existing window.  In
    // particular, it must not start another server while app.quit() is still
    // being processed by Electron.
    if (!ownsSingleInstanceLock) return;
    writeDesktopLog('Desktop-Anwendung gestartet.');
    if (dataMigration.status === 'moved' || dataMigration.status === 'copied') writeDesktopLog('Bisherige Daten aus KnuddelsEmulator übernommen (' + dataMigration.status + ').');
    if (dataMigration.cleanupError) writeDesktopLog('Alter Datenordner KnuddelsEmulator konnte nicht vollständig entfernt werden: ' + dataMigration.cleanupError.message);
    let initialApp = findRegisteredApp(registry, settings.lastApp);
    if (!initialApp || !fs.existsSync(appDirectory(initialApp))) {
        initialApp = registry.apps.find(function(entry) { return fs.existsSync(appDirectory(entry)); });
    }
    if (!initialApp) {
        const choice = await dialog.showMessageBox({
            type: 'info', buttons: ['dist-Ordner auswählen', 'Beenden'], defaultId: 0, cancelId: 1,
            message: 'App auswählen',
            detail: 'Wähle den dist-Ordner einer UserApp.'
        });
        if (choice.response !== 0) { app.quit(); return; }
        initialApp = await registerAdditionalApp({ activate: false });
        if (!initialApp) { app.quit(); return; }
    }
    await switchApp(initialApp.alias);
}).catch(function(error) { showDesktopError(error); app.quit(); });
app.on('before-quit', function() { closeWatcher(); if (serverChild) { try { serverChild.kill(); } catch (_) {} } });
app.on('window-all-closed', function() { if (process.platform !== 'darwin' && !switchingApp) app.quit(); });
