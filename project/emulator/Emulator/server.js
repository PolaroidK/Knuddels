/**
 * K-UserAppEmulator - Server
 * Simuliert einen Knuddels Chat-Channel zum lokalen Testen von UserApps.
 * 
 * Usage: node server.js [App-Alias | AppVerzeichnis]
 */

const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');
const fs = require('fs');
const { AppRunner } = require('./runtime/appRunner');
const { normalizeClientType } = require('./runtime/clientPlatform');
const { loadAppRegistry, findRegisteredApp, getMissingAppDirectories, getUserRegistryPath, loadUserApps, mergeAppRegistries } = require('./runtime/emulatorApps');

const CAPABILITY_REPORT_DIR = process.env.EMULATOR_REPORTS_DIR ? path.resolve(process.env.EMULATOR_REPORTS_DIR) : path.join(__dirname, 'reports');
const APP_ASSET_TYPES = Object.freeze({
    '.glb': 'model/gltf-binary',
    '.gltf': 'model/gltf+json',
    '.wasm': 'application/wasm',
    '.webp': 'image/webp',
    '.png': 'image/png',
    '.json': 'application/json; charset=utf-8',
    '.wav': 'audio/wav',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
    '.otf': 'font/otf'
});

function setAppAssetHeaders(res, filePath) {
    const contentType = APP_ASSET_TYPES[path.extname(filePath).toLowerCase()];
    if (contentType) res.type(contentType);
}

let softwareRendering = process.env.EMULATOR_SOFTWARE_GL === '1';
const softwareRenderingForcedByEnvironment = softwareRendering;

function getSoftwareRenderingInfo() {
    return {
        softwareRendering: softwareRendering,
        source: softwareRenderingForcedByEnvironment ? 'EMULATOR_SOFTWARE_GL' : (softwareRendering ? 'emulator-ui' : 'gpu-default')
    };
}

// --- Konfiguration ---
const baseAppRegistry = loadAppRegistry();
let userApps = [];
try { userApps = loadUserApps(getUserRegistryPath()); } catch (error) { console.warn('Benutzerdefinierte App-Registry wird ignoriert:', error.message); }
const appRegistry = mergeAppRegistries(baseAppRegistry, userApps);
getMissingAppDirectories(appRegistry).forEach(function(appEntry) {
    console.warn(`App-Verzeichnis fehlt (wird übersprungen): ${appEntry.name} – ${appEntry.path}`);
});
const requestedApp = process.argv[2] || process.env.EMULATOR_APP || 'hall-of-games';
const registeredApp = findRegisteredApp(appRegistry, requestedApp);
const APP_DIR = registeredApp ? registeredApp.path : requestedApp;
const APP_PROFILE_ID = process.env.EMULATOR_APP_PROFILE || (registeredApp ? registeredApp.alias : path.basename(String(requestedApp || 'app')));
const PREFERRED_PORT = Number(process.env.PORT || (registeredApp && registeredApp.port) || 3000);
const HOST = process.env.EMULATOR_HOST || '127.0.0.1';
const browserHost = HOST === '0.0.0.0' || HOST === '::' ? '127.0.0.1' : HOST;
let activePort = PREFERRED_PORT;
function getEmulatorUrl() { return `http://${browserHost}:${activePort}`; }

const resolvedAppDir = APP_DIR ? path.resolve(__dirname, APP_DIR) : '';

if (!fs.existsSync(resolvedAppDir)) {
    console.error(`App-Verzeichnis nicht gefunden: ${resolvedAppDir || requestedApp}`);
    console.error(`Verfügbare App-Aliase: ${appRegistry.apps.map(function(appEntry) { return appEntry.alias; }).join(', ')}`);
    process.exit(1);
}

if (!fs.existsSync(path.join(resolvedAppDir, 'main.js'))) {
    console.error(`main.js nicht gefunden in: ${resolvedAppDir}`);
    process.exit(1);
}

// App-Config lesen
let appConfig = {};
const configPath = path.join(resolvedAppDir, 'app.config');
if (fs.existsSync(configPath)) {
    const lines = fs.readFileSync(configPath, 'utf-8').split('\n');
    lines.forEach(line => {
        const trimmed = line.trim();
        if (trimmed && !trimmed.startsWith('#')) {
            const eqIdx = trimmed.indexOf('=');
            if (eqIdx > 0) {
                appConfig[trimmed.substring(0, eqIdx).trim()] = trimmed.substring(eqIdx + 1).trim();
            }
        }
    });
}

console.log(`\n╔══════════════════════════════════════════════════╗`);
console.log(`║   K-UserAppEmulator                      ║`);
console.log(`╠══════════════════════════════════════════════════╣`);
console.log(`║   App: ${(appConfig.appName || path.basename(resolvedAppDir)).padEnd(41)}║`);
console.log(`║   Version: ${(appConfig.appVersion || '?').padEnd(37)}║`);
console.log(`║   Verzeichnis: ${path.basename(resolvedAppDir).padEnd(33)}║`);
console.log(`╚══════════════════════════════════════════════════╝\n`);

// --- Express + WebSocket Server ---
const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

app.use(express.json({ limit: '3mb' }));

// Emulator-UI statisch ausliefern
app.use('/emulator', express.static(path.join(__dirname, 'www')));
  // electron-builder keeps the runtime package lean and can omit examples/.
  // Serve the packaged copy as a fallback so GLTFLoader and MeshoptDecoder are
  // available in both the source checkout and the installed desktop app.
  const threeVendorDirectories = [path.join(__dirname, 'node_modules', 'three')];
  const packagedThreeDirectory = process.resourcesPath
      ? path.join(process.resourcesPath, 'vendor', 'three')
      : path.resolve(__dirname, '..', 'vendor', 'three');
  if (fs.existsSync(packagedThreeDirectory)) threeVendorDirectories.push(packagedThreeDirectory);
  threeVendorDirectories.forEach(function(directory) {
      app.use('/emulator/vendor/three', express.static(directory));
  });

app.get('/emulator/runtime-info', function(req, res) {
    res.json(Object.assign({ host: HOST }, getSoftwareRenderingInfo()));
});

app.post('/emulator/browser-rendering', function(req, res) {
    const requested = !!(req.body && req.body.softwareRendering);
    if (softwareRenderingForcedByEnvironment && !requested) {
        res.status(409).json(Object.assign({ error: 'EMULATOR_SOFTWARE_GL=1 erzwingt Software-Rendering.' }, getSoftwareRenderingInfo()));
        return;
    }
    if (requested !== softwareRendering) {
        res.status(409).json({ error: 'Der Browserrenderer kann hier nicht umgeschaltet werden. Nutze das Emulator-Menü der Desktop-Anwendung und starte sie neu.' });
        return;
    }
    res.json(Object.assign({ restarted: false }, getSoftwareRenderingInfo()));
});

// The probe runs in the browser and posts only its local diagnostic result.
// Persist a stable latest copy so a test run can be attached to a bug report.
app.post('/emulator/capability-report', function(req, res) {
    const report = req.body;
    if (!report || typeof report !== 'object' || !report.profile || !report.checks) {
        res.status(400).json({ error: 'Ungültiger Fähigkeitsbericht.' });
        return;
    }
    try {
        fs.mkdirSync(CAPABILITY_REPORT_DIR, { recursive: true });
        const savedAt = new Date().toISOString();
        const profileId = String(report.profile).replace(/[^a-z0-9-]/gi, '').toLowerCase() || 'unknown';
        const persisted = Object.assign({}, report, { savedAt: savedAt });
        const reportJson = JSON.stringify(persisted, null, 2);
        fs.writeFileSync(path.join(CAPABILITY_REPORT_DIR, 'latest-capability-report.json'), reportJson);
        fs.writeFileSync(path.join(CAPABILITY_REPORT_DIR, 'capability-' + profileId + '.json'), reportJson);
        if (typeof report.screenshot === 'string' && report.screenshot.startsWith('data:image/png;base64,')) {
            const screenshot = Buffer.from(report.screenshot.substring('data:image/png;base64,'.length), 'base64');
            fs.writeFileSync(path.join(CAPABILITY_REPORT_DIR, 'latest-capability-screenshot.png'), screenshot);
            fs.writeFileSync(path.join(CAPABILITY_REPORT_DIR, 'capability-' + profileId + '.png'), screenshot);
        }
        res.json({ savedAt: savedAt });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// App-Seiten werden nicht per document.write() in ein about:blank-iframe
// geschrieben. Einige WebViews (darunter der Codex-Browser) führen diesen
// Ladeweg nicht als vollständige Seitennavigation aus und zeigen dann nur ein
// leeres Frame. Diese Route liefert die App als echte iframe-Navigation aus
// und fügt die Emulator-API vor den Skripten der App ein.
app.get('/emulator/app-frame', function(req, res) {
    let targetRunner;
    try { targetRunner = appRunner.cluster.get(String(req.query.instance || 'root')); }
    catch (error) { res.status(404).type('text/plain').send(error.message); return; }
    const wwwDir = path.join(targetRunner.appDir, 'www');
    const requestedPath = String(req.query.path || '').replace(/\\/g, '/');
    const candidatePath = path.resolve(wwwDir, requestedPath);
    const relativePath = path.relative(wwwDir, candidatePath);

    // Nur Dateien innerhalb des App-www-Verzeichnisses bereitstellen.
    if (!requestedPath || relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
        res.status(400).type('text/plain').send('Ungültiger App-Pfad.');
        return;
    }

    let pageData;
    try {
        const encodedConfig = String(req.query.config || '');
        pageData = encodedConfig
            ? JSON.parse(Buffer.from(encodedConfig, 'base64url').toString('utf8'))
            : {};
    } catch (error) {
        res.status(400).type('text/plain').send('Ungültige App-Konfiguration.');
        return;
    }

    fs.readFile(candidatePath, 'utf8', function(error, html) {
        if (error) {
            res.status(error.code === 'ENOENT' ? 404 : 500).type('text/plain')
                .send(`App-Seite konnte nicht geladen werden: ${requestedPath}`);
            return;
        }

        const directory = path.posix.dirname(requestedPath);
        const record = appRunner.cluster.instances.get(targetRunner.options.instanceId);
        const basePath = appRunner.cluster.assetBase(record) + (directory === '.' ? '' : directory + '/');
        pageData.cacheInvalidationId = appRunner.cluster.cacheId(record);
        pageData.instanceId = record.id;
        const configJson = JSON.stringify(pageData).replace(/<\//g, '<\\/');
        const injection = '<base href="' + basePath + '">' +
            '<scr' + 'ipt>window.__EMULATOR_CONFIG = ' + configJson + ';</scr' + 'ipt>' +
            '<scr' + 'ipt src="/emulator/compatibility.js"></scr' + 'ipt>' +
            '<scr' + 'ipt src="/emulator/client-api.js"></scr' + 'ipt>';

        if (/<head[^>]*>/i.test(html)) {
            html = html.replace(/<head[^>]*>/i, '$&' + injection);
        } else if (/<html[^>]*>/i.test(html)) {
            html = html.replace(/<html[^>]*>/i, '$&<head>' + injection + '</head>');
        } else {
            html = '<head>' + injection + '</head>' + html;
        }

        res.type('html').send(html);
    });
});

// App www-Dateien ausliefern
const wwwDir = path.join(resolvedAppDir, 'www');
if (fs.existsSync(wwwDir)) {
    app.use('/app', express.static(wwwDir, { setHeaders: setAppAssetHeaders }));
}
app.use('/app-instances/:instanceId', function(req, res, next) {
    try { const runtime = appRunner.cluster.get(req.params.instanceId); express.static(path.join(runtime.appDir, 'www'), { setHeaders: setAppAssetHeaders })(req, res, next); }
    catch (error) { res.status(404).type('text/plain').send(error.message); }
});

// Redirect root to emulator UI
app.get('/', (req, res) => {
    res.redirect('/emulator/index.html');
});

// --- App Runtime ---
const appRunner = new AppRunner(resolvedAppDir, appConfig, {
    // The desktop wrapper sets this to %LOCALAPPDATA%\\de.solvex.userappemulator\\app-data.
    // Do not write mutable game data into a packaged Program Files install.
    persistenceRoot: process.env.EMULATOR_RUNTIME_DATA_ROOT,
    accessibleDomains: (process.env.EMULATOR_ALLOWED_DOMAINS || '').split(',').map(value => value.trim()).filter(Boolean)
});

function resolveRuntime(req) { return appRunner.cluster.get(String(req.query.instance || 'root')); }

app.get('/api/compatibility', function(req, res) {
    try { res.set('Cache-Control', 'no-store').json(resolveRuntime(req).getCompatibilityReport()); }
    catch (error) { res.status(404).json({ error: error.message }); }
});

app.post('/api/test-scenario', function(req, res) {
    try {
        const appRunner = resolveRuntime(req);
        const broadcast = data => broadcastForInstance(data, appRunner.options.instanceId);
        const changes = req.body || {};
        if (changes.settings !== undefined) appRunner.localPayments.settings(changes.settings);
        if (changes.channel !== undefined) {
            const channel = changes.channel;
            if (typeof channel.topic !== 'string' || !['Everyone', 'OnlyWithTalkPermission', 'FilteredByModerators'].includes(channel.talkMode) || typeof channel.visible !== 'boolean') throw new TypeError('Ungültige Channelvorgabe.');
            Object.assign(appRunner.virtualServices.state.channel, { topic: channel.topic, talkMode: channel.talkMode, visible: channel.visible }); appRunner.virtualServices.save();
        }
        if (changes.purchase !== undefined) appRunner.localPayments.complete(changes.purchase.id, changes.purchase.accept === true, changes.purchase.productId);
        if (changes.accessibleDomains !== undefined) {
            appRunner.externalServerAccess.setDomains(changes.accessibleDomains);
            appRunner.virtualServices.state.domains = appRunner.externalServerAccess.domains;
            appRunner.virtualServices.save();
        }
        if (changes.nick !== undefined) {
            const bot = appRunner.vmContext && appRunner.vmContext.KnuddelsServer.getDefaultBotUser();
            const user = bot && bot.getNick() === changes.nick ? bot : appRunner.onlineUsers.get(changes.nick);
            if (!user) throw new Error('Testnutzer wurde nicht gefunden. Bitte zuerst den Channel betreten.');
            if (changes.deleteUser) {
                if (user === bot) throw new Error('Der App-Bot kann nicht als Testnutzer gelöscht werden.');
                appRunner.deleteTestUser(changes.nick);
                broadcast({ type: 'testUserDeleted', nick: changes.nick });
                broadcast({ type: 'userLeft', nick: changes.nick, users: appRunner.getOnlineUserNicks(), usersWithIcons: appRunner.getOnlineUsersWithIcons() });
            } else {
                const wasOnline = user.isOnlineInChannel();
                appRunner.virtualServices.scenario(user, changes);
                if (wasOnline && !user.isOnlineInChannel()) {
                    sendToUserInInstance(changes.nick, { type: 'joinRejected', message: 'Der Testnutzer wurde im Szenario gesperrt.' }, appRunner.options.instanceId);
                    broadcast({ type: 'userLeft', nick: changes.nick, users: appRunner.getOnlineUserNicks(), usersWithIcons: appRunner.getOnlineUsersWithIcons() });
                }
            }
        }
        res.json(appRunner.getCompatibilityReport());
    } catch (error) { res.status(400).json({ error: error.message }); }
});

app.get('/api/test-apps', function(req, res) {
    res.json(appRegistry.apps.map(entry => ({ alias: entry.alias, name: entry.name })));
});

app.post('/api/test-instance', function(req, res) {
    try {
        const runtime = resolveRuntime(req); const body = req.body || {}; let target = runtime;
        if (body.action === 'copy') target = runtime.cluster.createCopy(runtime, body.channelName);
        else if (body.action === 'peer') {
            const entry = findRegisteredApp(appRegistry, body.alias);
            if (!entry || !fs.existsSync(entry.path)) throw new Error('Registrierter App-Build wurde nicht gefunden.');
            const config = {};
            fs.readFileSync(path.join(entry.path, 'app.config'), 'utf8').split('\n').forEach(line => {
                const match = line.match(/^\s*([^#=]+?)\s*=\s*(.*)$/); if (match) config[match[1]] = match[2].trim();
            });
            target = runtime.cluster.createPeer(runtime, entry.path, config);
        } else if (body.action === 'restart') runtime.restart();
        else if (body.action === 'stop') runtime.shutdown();
        else throw new Error('Unbekannte Instanzaktion.');
        res.json({ instanceId: target.options.instanceId, instances: runtime.cluster.snapshot() });
    } catch (error) { res.status(400).json({ error: error.message }); }
});

// Broadcast an alle WebSocket-Clients
function broadcastForInstance(data, instanceId = 'root') {
    const msg = JSON.stringify(data);
    wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN && client._instanceId === instanceId) {
            client.send(msg);
        }
    });
}

// Broadcast an einen bestimmten User (nach Nick filtern)
function sendToUserInInstance(nick, data, instanceId = 'root') {
    const msg = JSON.stringify(data);
    wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN && client._emulatorNick === nick && client._instanceId === instanceId) {
            client.send(msg);
        }
    });
}

// Emulator-Event-Handler: wird von der API-Implementierung aufgerufen
function bindRuntimeEvents(appRunner) {
const instanceId = appRunner.options.instanceId;
const broadcast = data => broadcastForInstance(data, instanceId);
const sendToUser = (nick, data) => sendToUserInInstance(nick, data, instanceId);
appRunner.onCreateInstance = bindRuntimeEvents;
appRunner.setEventHandler({
    onPublicMessage: function(botNick, message) {
        broadcast({ type: 'publicMessage', nick: botNick, message: message, isBot: true });
    },
    onPrivateMessage: function(fromNick, toNick, message) {
        sendToUser(toNick, { type: 'privateMessage', from: fromNick, message: message });
        // Auch im Log zeigen
        broadcast({ type: 'log', level: 'info', message: `[PM ${fromNick} → ${toNick}]: ${message}` });
    },
    onPostMessage: function(fromNick, toNick, topic, text) {
        sendToUser(toNick, { type: 'postMessage', from: fromNick, topic: topic, text: text });
        broadcast({ type: 'log', level: 'info', message: `[Post ${fromNick} → ${toNick}] ${topic}: ${text}` });
    },
    onAppContentShow: function(nick, sessionId, htmlPath, pageData, viewMode, width, height, responsive, loading) {
        sendToUser(nick, {
            type: 'appContent',
            sessionId: sessionId,
            htmlPath: htmlPath,
            pageData: pageData,
            viewMode: viewMode,
            width: width,
            height: height,
            responsive: responsive,
            loading: loading,
            cacheId: appRunner.cluster.cacheId(appRunner.cluster.instances.get(instanceId))
        });
    },
    onAppContentReplace: function(nick, sessionId, htmlPath, pageData, viewMode, width, height, responsive, loading) {
        sendToUser(nick, {
            type: 'appContentReplace',
            sessionId: sessionId,
            htmlPath: htmlPath,
            pageData: pageData,
            viewMode: viewMode,
            width: width,
            height: height,
            responsive: responsive,
            loading: loading,
            cacheId: appRunner.cluster.cacheId(appRunner.cluster.instances.get(instanceId))
        });
    },
    onAppContentRemove: function(nick, sessionId) {
        sendToUser(nick, { type: 'appContentRemove', sessionId: sessionId });
    },
    onAppContentSettings: function(nick, sessionId, htmlPath, pageData, viewMode, width, height, responsive) {
        sendToUser(nick, { type: 'appContentSettings', sessionId, viewMode, width, height, responsive });
    },
    onSessionEvent: function(nick, sessionId, eventType, eventData) {
        sendToUser(nick, { type: 'sessionEvent', sessionId: sessionId, eventType: eventType, eventData: eventData });
    },
    onPurchaseRequested: function(nick, purchase) { sendToUser(nick, { type: 'testPurchase', purchase }); },
    onCacheInvalidated: function(cacheId) { broadcast({ type: 'cacheInvalidated', cacheId }); },
    onAppRestarted: function() { broadcast({ type: 'appRestarted', commands: appRunner.getRegisteredCommands(), cacheId: appRunner.cluster.cacheId(appRunner.cluster.instances.get(instanceId)) }); },
    onNicklistIconUpdate: function(nick, icons) {
        broadcast({
            type: 'nicklistIconUpdate',
            nick: nick,
            icons: icons,
            users: appRunner.getOnlineUsersWithIcons()
        });
    },
    onLog: function(level, message) {
        broadcast({ type: 'log', level: level, message: message });
        const colors = { debug: '\x1b[90m', info: '\x1b[36m', warn: '\x1b[33m', error: '\x1b[31m', fatal: '\x1b[35m' };
        console.log(`${colors[level] || ''}[${level.toUpperCase()}] ${message}\x1b[0m`);
    }
});

}
bindRuntimeEvents(appRunner);

// --- WebSocket-Verbindungen ---
wss.on('connection', function(ws, request) {
    const instanceId = new URL(request.url, 'http://localhost').searchParams.get('instance') || 'root';
    try { ws._runner = resolveRuntime({ query: { instance: instanceId } }); } catch (error) { ws.close(1008, error.message); return; }
    ws._instanceId = instanceId;
    const appRunner = ws._runner;
    const broadcast = data => broadcastForInstance(data, instanceId);
    ws._emulatorNick = null;

    ws.on('message', function(raw) {
        let msg;
        try {
            msg = JSON.parse(raw);
        } catch (e) {
            return;
        }

        if (!msg || typeof msg !== 'object') return;
        try { switch (msg.type) {
            // User betritt den Channel
            case 'join': {
                ws._emulatorNick = msg.nick;
                ws._emulatorClientType = normalizeClientType(msg.clientType);
                const joinedUser = appRunner.userJoin(
                    msg.nick,
                    msg.gender || 'Male',
                    msg.age || 25,
                    {
                        isChannelModerator: msg.roles && msg.roles.isChannelModerator === true,
                        // Accept the former wire format as an AppManager for
                        // external clients while the bundled UI uses roles.
                        isAppManager: msg.roles ? msg.roles.isAppManager === true : msg.role === 'admin'
                    },
                    ws._emulatorClientType,
                    msg.isAgeVerified === true
                );
                if (!joinedUser) { ws._emulatorNick = null; ws.send(JSON.stringify({ type: 'joinRejected', message: appRunner._stopped ? 'Die Testinstanz ist gestoppt.' : 'Der Testnutzer ist gesperrt.' })); break; }
                if (ws._emulatorClientType === 'IOS' && !appRunner.compatibility.appleIdPresent()) {
                    ws.send(JSON.stringify({ type: 'compatibilityWarning', message: 'iOS: In app.config fehlt eine Apple-Entwickler-ID oder es steht dort ein Platzhalter. App-Fenster bleiben deshalb geschlossen.' }));
                }
                broadcast({
                    type: 'userJoined',
                    nick: msg.nick,
                    users: appRunner.getOnlineUserNicks(),
                    usersWithIcons: appRunner.getOnlineUsersWithIcons()
                });
                broadcast({ type: 'log', level: 'info', message: `${msg.nick} hat den Channel betreten.` });
                break;
            }

            // User verlässt den Channel
            case 'leave': {
                if (ws._emulatorNick) {
                    appRunner.userLeave(ws._emulatorNick);
                    broadcast({
                        type: 'userLeft',
                        nick: ws._emulatorNick,
                        users: appRunner.getOnlineUserNicks(),
                        usersWithIcons: appRunner.getOnlineUsersWithIcons()
                    });
                    broadcast({ type: 'log', level: 'info', message: `${ws._emulatorNick} hat den Channel verlassen.` });
                    ws._emulatorNick = null;
                }
                break;
            }

            // Öffentliche Chat-Nachricht
            case 'publicMessage': {
                if (ws._emulatorNick) {
                    // App entscheidet via mayShowPublicMessage ob die Nachricht angezeigt wird
                    const mayShow = appRunner.handlePublicMessage(ws._emulatorNick, msg.message);
                    if (mayShow) {
                        broadcast({ type: 'publicMessage', nick: ws._emulatorNick, message: msg.message, isBot: false });
                    }
                }
                break;
            }

            case 'privateMessage': {
                if (ws._emulatorNick) appRunner.handlePrivateMessage(ws._emulatorNick, msg.message);
                break;
            }
            case 'publicEventMessage': {
                if (ws._emulatorNick && appRunner.handlePublicEventMessage(ws._emulatorNick, msg.message)) broadcast({ type: 'publicMessage', nick: ws._emulatorNick, message: msg.message, isBot: false });
                break;
            }
            case 'completeTestPurchase': {
                const request = appRunner.virtualServices.state.purchases.find(purchase => purchase.id === msg.id);
                const user = appRunner.onlineUsers.get(ws._emulatorNick);
                if (!request || !user || request.userId !== user.getUserId()) throw new Error('Dieser Testkauf gehört nicht zum verbundenen Nutzer.');
                const result = appRunner.localPayments.complete(msg.id, msg.accept === true, msg.productId);
                ws.send(JSON.stringify({ type: 'testPurchaseResult', result })); break;
            }

            // Chat-Command (startet mit /)
            case 'chatCommand': {
                if (ws._emulatorNick) {
                    // Emulator-interne Commands abfangen
                    msg.command = String(msg.command || '').toLowerCase();
                    if (msg.command === 'me') {
                        if (appRunner.handlePublicActionMessage(ws._emulatorNick, msg.params || '')) broadcast({ type: 'publicMessage', nick: ws._emulatorNick, message: '* ' + (msg.params || ''), isBot: false });
                    } else if (msg.command === 'apptop') {
                        handleApptopCommand(ws, msg.params);
                    } else {
                        appRunner.handleChatCommand(ws._emulatorNick, msg.command, msg.params);
                    }
                }
                break;
            }

            // Event vom Frontend der App (Client.sendEvent)
            case 'clientEvent': {
                if (ws._emulatorNick) {
                    appRunner.handleClientEvent(ws._emulatorNick, msg.sessionId, msg.eventType, msg.eventData);
                }
                break;
            }

            // App-Content-Session geschlossen
            case 'appContentClosed': {
                if (ws._emulatorNick) {
                    appRunner.handleAppContentClosed(ws._emulatorNick, msg.sessionId);
                }
                break;
            }

            // Abfrage der registrierten Commands
            case 'getCommands': {
                ws.send(JSON.stringify({
                    type: 'commands',
                    commands: appRunner.getRegisteredCommands()
                }));
                break;
            }

            // Liste der registrierten GlobalApps (Menü "Apps und Spiele")
            case 'getGlobalApps': {
                ws.send(JSON.stringify({
                    type: 'globalApps',
                    apps: appRunner.getRegisteredGlobalApps(ws._emulatorNick)
                }));
                break;
            }

            // Eine GlobalApp öffnen (Klick auf App-Kachel im linken Menü)
            case 'openGlobalApp': {
                if (ws._emulatorNick) {
                    const ok = appRunner.openGlobalAppForUser(ws._emulatorNick, msg.appId);
                    if (!ok) {
                        ws.send(JSON.stringify({ type: 'log', level: 'warn', message: `GlobalApp "${msg.appId}" konnte nicht geöffnet werden (Channel betreten?).` }));
                    }
                } else {
                    ws.send(JSON.stringify({ type: 'log', level: 'warn', message: 'Bitte zuerst den Channel betreten, um eine GlobalApp zu öffnen.' }));
                }
                break;
            }

            // Status-Abfrage
            case 'getStatus': {
                ws.send(JSON.stringify({
                    type: 'status',
                    appName: appRunner.appConfig.appName || path.basename(appRunner.appDir),
                    appVersion: appRunner.appConfig.appVersion || '?',
                    users: appRunner.getOnlineUserNicks(),
                    usersWithIcons: appRunner.getOnlineUsersWithIcons(),
                    commands: appRunner.getRegisteredCommands(),
                    rhinoWarnings: appRunner.getRhinoWarnings()
                    , cacheId: appRunner.cluster.cacheId(appRunner.cluster.instances.get(instanceId)), instanceId: instanceId
                }));
                break;
            }
        } } catch (error) { ws.send(JSON.stringify(msg.type === 'completeTestPurchase'
            ? { type: 'testPurchaseResult', result: { error: error.message } }
            : { type: 'log', level: 'error', message: error.message })); }
    });

    ws.on('close', function() {
        if (ws._emulatorNick) {
            appRunner.userLeave(ws._emulatorNick);
            broadcast({
                type: 'userLeft',
                nick: ws._emulatorNick,
                users: appRunner.getOnlineUserNicks(),
                usersWithIcons: appRunner.getOnlineUsersWithIcons()
            });
            broadcast({ type: 'log', level: 'info', message: `${ws._emulatorNick} hat den Channel verlassen (Verbindung getrennt).` });
        }
    });
});

// --- App starten ---
try {
    appRunner.start();
    console.log(`\n✓ App erfolgreich gestartet!`);
} catch (e) {
    appRunner.startupError = e.message;
    appRunner.shutdown();
    console.error(`\n✗ Fehler beim Starten der App:`, e.message);
    console.error(e.stack);
}

// --- Emulator Command: /apptop ---
function handleApptopCommand(ws, params) {
    const runtime = ws._runner;
    const key = (params || '').trim();
    if (!key) {
        // List all available toplists
        const toplists = runtime.getAvailableToplists();
        ws.send(JSON.stringify({ type: 'toplistOverview', toplists: toplists }));
    } else {
        // Show rankings for a specific toplist
        const result = runtime.getToplistRankings(key);
        if (result) {
            ws.send(JSON.stringify({
                type: 'toplistDetail',
                displayName: result.displayName,
                ascending: result.ascending,
                entries: result.entries
            }));
        } else {
            ws.send(JSON.stringify({
                type: 'toplistError',
                message: 'Toplist "' + key + '" nicht gefunden.'
            }));
        }
    }
}

// --- Server starten ---
function onServerListening() {
    console.log(`\n→ Emulator-UI: ${getEmulatorUrl()}`);
    console.log(`  Bindung: ${HOST}:${activePort}`);
    console.log(`  Rendering: ${softwareRendering ? 'Software (SwiftShader)' : 'GPU (Standard)'}`);
    console.log(`\nDrücke Ctrl+C zum Beenden.\n`);

    console.log('  Browserstart: deaktiviert (integrierten Codex-Browser verwenden)');
}

function listenOnAvailablePort(port, attempts) {
    const onError = function(error) {
        if (error.code === 'EADDRINUSE' && attempts < 100) {
            const fallbackPort = port + 1;
            console.warn(`Port ${port} ist belegt; verwende stattdessen Port ${fallbackPort}.`);
            listenOnAvailablePort(fallbackPort, attempts + 1);
            return;
        }
        console.error('Emulator-Server konnte nicht gestartet werden:', error.message);
        process.exitCode = 1;
    };
    server.once('error', onError);
    server.listen(port, HOST, function() {
        server.removeListener('error', onError);
        activePort = port;
        onServerListening();
    });
}

listenOnAvailablePort(PREFERRED_PORT, 0);

// Graceful shutdown
process.on('SIGINT', () => {
    console.log('\nFahre herunter...');
    try {
        appRunner.cluster.shutdownAll();
    } catch (e) {
        console.error('Fehler beim Shutdown:', e.message);
    }
    process.exit(0);
});
