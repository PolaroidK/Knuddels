const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { eventData } = require('./compatibilityPolicy');

class LocalAppCluster {
    constructor() { this.instances = new Map(); this.counter = 0; this.updates = new Map(); }

    attach(runner) {
        const id = runner.options.instanceId || 'root';
        if (this.instances.has(id)) throw new Error('Die lokale Instanz-ID ist bereits belegt.');
        runner.options.instanceId = id;
        const record = { id, uid: ++this.counter, runner, family: runner.options.rootInstanceId || id, startedAt: new Date(), cacheVersion: 1, files: null };
        this.instances.set(id, record); return record;
    }

    get(id = 'root') { const record = this.instances.get(id); if (!record) throw new Error('Lokale App-Instanz wurde nicht gefunden.'); return record.runner; }

    createCopy(origin, channelName) {
        if (String(origin.appConfig.multiChannel).toLowerCase() !== 'true') throw new Error('Diese App erlaubt keine Tochterchannel: multiChannel=true fehlt in app.config.');
        const root = this.instances.get(origin.options.instanceId).family;
        const copies = Array.from(this.instances.values()).filter(record => record.family === root && record.id !== root);
        if (copies.length >= 9) throw new Error('Das lokale Limit von neun Tochterchanneln ist erreicht.');
        const name = channelName || (origin.options.rootChannelName || origin.appConfig.appName) + ' ' + (copies.length + 1);
        if (typeof name !== 'string' || !name.trim() || Array.from(this.instances.values()).some(record => this.channel(record) === name)) throw new Error('Der Channelname muss eindeutig und nicht leer sein.');
        const id = 'copy_' + (this.counter + 1);
        const { AppRunner } = require('./appRunner');
        const runner = new AppRunner(origin.appDir, { ...origin.appConfig }, { ...origin.options, instanceId: id, rootInstanceId: root,
            channelName: name, rootChannelName: origin.options.rootChannelName || origin.options.channelName || origin.appConfig.appName,
            persistenceRoot: path.join(origin.options.persistenceRoot || path.dirname(origin.persistenceDir), 'instances', id), cluster: this });
        if (origin.onCreateInstance) origin.onCreateInstance(runner);
        try { runner.start(); return runner; }
        catch (error) { runner.startupError = error.message; runner.shutdown(); throw error; }
    }

    createPeer(origin, appDir, appConfig) {
        const id = 'app_' + (this.counter + 1);
        const { AppRunner } = require('./appRunner');
        const runner = new AppRunner(appDir, appConfig, { ...origin.options, instanceId: id, rootInstanceId: id,
            channelName: origin.options.channelName || origin.appConfig.appName,
            rootChannelName: origin.options.rootChannelName || origin.options.channelName || origin.appConfig.appName,
            persistenceRoot: path.join(origin.options.persistenceRoot || path.dirname(origin.persistenceDir), 'instances', id), cluster: this });
        if (origin.onCreateInstance) origin.onCreateInstance(runner);
        try { runner.start(); return runner; }
        catch (error) { runner.startupError = error.message; runner.shutdown(); throw error; }
    }

    channel(record) { return record.runner.options.channelName || record.runner.appConfig.appName || record.id; }

    family(record) { return Array.from(this.instances.values()).filter(other => other.family === record.family); }

    files(runner) {
        const result = new Map();
        if (!fs.existsSync(runner.appDir)) return result;
        const visit = directory => {
            for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
                const absolute = path.join(directory, entry.name);
                const persistence = path.resolve(runner.options.persistenceRoot || runner.persistenceDir);
                if (entry.name === '.git' || entry.name === 'node_modules' || entry.name === 'release' || absolute === persistence || absolute.startsWith(persistence + path.sep)) continue;
                if (entry.isDirectory()) visit(absolute);
                else if (entry.isFile()) result.set(path.relative(runner.appDir, absolute).replace(/\\/g, '/'), crypto.createHash('sha256').update(fs.readFileSync(absolute)).digest('hex'));
            }
        };
        visit(runner.appDir); return result;
    }

    configure(runner, context) {
        const record = this.instances.get(runner.options.instanceId);
        record.startedAt = new Date();
        record.files = record.files || this.files(runner);
        const access = context.KnuddelsServer.getAppAccess();
        access.getOwnInstance = () => this.facade(record, record);
        access.getAllRunningAppsInChannel = (includeSelf = false) => Array.from(this.instances.values()).filter(other => !other.runner._stopped &&
            this.channel(other) === this.channel(record) && (includeSelf || other !== record)).map(other => this.facade(record, other));
        access.getRunningAppInChannel = appId => access.getAllRunningAppsInChannel(true).find(instance => instance.getAppInfo().getAppId() === appId) || null;
        const originalInfo = context.KnuddelsServer.getAppInfo();
        originalInfo.getAppUid = () => record.uid;
        originalInfo.getRootAppUid = () => this.instances.get(record.family).uid;
        originalInfo.updateApp = (...args) => this.queueUpdate(record, ...args);
        originalInfo.stopApp = (...args) => this.stopFamily(record, ...args);
        originalInfo.getAppManagers = () => Array.from(runner.onlineUsers.values()).filter(user => user.isAppManager());
        context.KnuddelsServer.getAppManagers = originalInfo.getAppManagers;
        context.KnuddelsServer.getFullImagePath = name => this.assetBase(record) + name;
        const callback = runner.onInstanceConfigured;
        if (callback) callback(record);
    }

    assetBase(record) { return record.id === 'root' ? '/app/' : '/app-instances/' + encodeURIComponent(record.id) + '/'; }

    facade(origin, target) {
        const runner = target.runner;
        return {
            getAppInfo: () => runner.vmContext.KnuddelsServer.getAppInfo(),
            getChannelName: () => this.channel(target), getStartDate: () => new Date(target.startedAt),
            isRootInstance: () => target.id === target.family,
            getRootInstance: () => this.facade(origin, this.instances.get(target.family)),
            getAllInstances: (includeSelf = true) => this.family(target).filter(record => !record.runner._stopped && (includeSelf || record !== target)).map(record => this.facade(origin, record)),
            getRegisteredChatCommandNames: () => runner.getRegisteredCommands(),
            getOnlineUsers: (...types) => runner.vmContext.KnuddelsServer.getChannel().getOnlineUsers(...types),
            sendAppEvent: (type, data) => {
                const payload = eventData(type, data);
                if (runner._stopped) throw new Error('Die Zielinstanz ist gestoppt.');
                runner.vmContext.KnuddelsServer.setTimeout(() => runner.virtualServices.hook('onAppEventReceived', this.facade(target, origin), type, payload), 0);
            },
            updateAppFiles: () => {
                const root = this.instances.get(target.family); const current = this.files(root.runner);
                const changed = Array.from(new Set([...root.files.keys(), ...current.keys()])).filter(file => root.files.get(file) !== current.get(file));
                this.family(root).forEach(record => { record.files = current; }); return changed;
            },
            invalidateClientCache: () => this.family(target).forEach(record => {
                record.cacheVersion++;
                if (record.runner.eventHandler && record.runner.eventHandler.onCacheInvalidated) record.runner.eventHandler.onCacheInvalidated(this.cacheId(record));
            }),
            updateApp: (...args) => this.queueUpdate(target, ...args),
            cancelUpdateApp: () => this.cancelUpdate(target.family),
            stopApp: (...args) => this.stopFamily(target, ...args)
        };
    }

    cacheId(record) { return 'emulator_' + record.id + '_' + record.cacheVersion; }

    queueUpdate(target, message, logMessage) {
        let pending = this.updates.get(target.family);
        if (pending) { pending.message = message; pending.logMessage = logMessage; return Math.ceil((pending.at - Date.now()) / 1000); }
        pending = { message, logMessage, at: Date.now() + 100 };
        pending.timer = setTimeout(() => {
            this.updates.delete(target.family);
            this.family(target).forEach(record => {
                try {
                    if (pending.message && !record.runner._stopped) record.runner.vmContext.KnuddelsServer.getDefaultBotUser().sendPublicMessage(pending.message);
                    if (pending.logMessage) record.runner._log('info', pending.logMessage);
                    record.runner._restarting = true; record.runner.restart();
                } catch (error) { record.runner.startupError = error.message; record.runner.shutdown(); record.runner._log('error', 'App-Neustart fehlgeschlagen: ' + error.message); }
                finally { record.runner._restarting = false; }
            });
        }, 100);
        this.updates.set(target.family, pending); return 1;
    }

    cancelUpdate(family) { const pending = this.updates.get(family); if (!pending) return false; clearTimeout(pending.timer); this.updates.delete(family); return true; }

    stopFamily(target, message, logMessage) {
        this.cancelUpdate(target.family);
        this.family(target).forEach(record => {
            if (message && !record.runner._stopped) record.runner.vmContext.KnuddelsServer.getDefaultBotUser().sendPublicMessage(message);
            if (logMessage) record.runner._log('info', logMessage);
            record.runner.shutdown();
        });
    }

    onShutdown(runner) {
        const record = this.instances.get(runner.options.instanceId);
        if (!runner._restarting) this.cancelUpdate(record.family);
        if (record.id === record.family && !runner._restarting) this.family(record).filter(other => other !== record).forEach(other => other.runner.shutdown());
    }

    shutdownAll() { Array.from(this.instances.values()).forEach(record => record.runner.shutdown()); }

    snapshot() { return Array.from(this.instances.values()).map(record => ({ id: record.id, rootId: record.family, channel: this.channel(record),
        appName: record.runner.appConfig.appName, running: !record.runner._stopped, cacheId: this.cacheId(record) })); }
}

module.exports = { LocalAppCluster };
