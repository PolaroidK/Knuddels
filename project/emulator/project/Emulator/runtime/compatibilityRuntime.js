const fs = require('fs');
const path = require('path');
const { CompatibilityPolicy, limits, eventData, cents, jsonCopy } = require('./compatibilityPolicy');
const { ContentSessions } = require('./contentSessions');
const { ExternalServerAccess } = require('./externalServerAccess');
const { VirtualServices } = require('./virtualServices');
const { PersistenceQueries } = require('./persistenceQueries');
const { ToplistRuntime } = require('./toplistRuntime');
const { UserScenarios } = require('./userScenarios');
const { DiceRuntime } = require('./diceRuntime');
const { configureGlobalApps } = require('./globalApps');
const { LocalPayments } = require('./localPayments');
const { LocalAppCluster } = require('./localAppCluster');

function initialize(runner) {
    runner.compatibility = new CompatibilityPolicy(runner.appConfig, (level, message) => runner._log(level, message));
    runner.contentSessions = new ContentSessions(runner);
    runner.virtualServices = new VirtualServices(runner);
    runner.externalServerAccess = new ExternalServerAccess(runner.compatibility, runner.options);
    if (runner.virtualServices.state.domains) runner.externalServerAccess.setDomains(runner.virtualServices.state.domains);
    runner._timers = new Map();
    runner._publicMessageTimes = [];
    runner._stopped = false;
    runner.runtimeErrors = [];
    runner.persistenceQueries = new PersistenceQueries(runner);
    runner.toplistRuntime = new ToplistRuntime(runner);
    runner.userScenarios = new UserScenarios(runner);
    runner.diceRuntime = new DiceRuntime(runner);
    runner.localPayments = new LocalPayments(runner);
    runner.cluster = runner.options.cluster || new LocalAppCluster();
    runner.cluster.attach(runner);
}

function configureUser(runner, user) {
    runner.toplistRuntime.wrapUser(user);
    user._supportedViewModes = runner.virtualServices.state.views[user.getUserId()];
    user.canShowAppViewMode = mode => runner.compatibility.canShow(user, mode);
    user.canSendAppContent = content => !user._sendingContent && !!content && runner.compatibility.canShow(user, content._viewMode);
    user.getKnuddelAmount = () => runner._createKnuddelAmount(runner.virtualServices.balance(user) / 100);
    user.getMaxKnuddelToApp = () => runner._createKnuddelAmount(runner.virtualServices.maximum(user) / 100);
    user.canTransferKnuddelToApp = amount => cents(amount.asNumber()) > 0 && runner.virtualServices.maximum(user) >= cents(amount.asNumber()) &&
        (user.isOnlineInChannel() || user._sessions.some(session => session._viewModeName === 'Global'));
    user.transferKnuddelToApp = (amount, reason, options) => runner.virtualServices.transfer(user,
        runner.vmContext.KnuddelsServer.getDefaultBotUser(), amount, reason, options, true);
    user.getKnuddelAccount = () => {
        runner.compatibility.notice('deprecated-knuddel-account', 'KnuddelAccount ist veraltet. Verwende getKnuddelAmount und transferKnuddelToApp.');
        return { getUser: () => user, getKnuddelAmount: user.getKnuddelAmount, getKnuddelAmountUnused: user.getKnuddelAmount,
            getKnuddelAmountUsed: () => runner._createKnuddelAmount(0), hasEnough: user.canTransferKnuddelToApp,
            use: user.transferKnuddelToApp,
            getTotalKnuddelAmountAppToUser: () => runner._createKnuddelAmount(((runner.virtualServices.state.totals[user.getUserId()] || {}).fromApp || 0) / 100),
            getTotalKnuddelAmountUserToApp: () => runner._createKnuddelAmount(((runner.virtualServices.state.totals[user.getUserId()] || {}).toApp || 0) / 100) };
    };
    user.getQuestAccess = () => runner.virtualServices.questAccess(user);
    user.sendEvent = (type, data) => {
        const payload = eventData(type, data);
        user._sessions.slice().forEach(session => session.sendEvent(type, payload));
    };
    user.getProfileLink = display => '°>' + (display || user.getNick()) + '|/w ' + user.getNick() + '<°';
    runner.userScenarios.configureUser(user);
}

function configureBot(runner, bot) {
    const publish = bot.sendPublicMessage;
    bot.sendPublicMessage = message => {
        const now = Date.now();
        runner._publicMessageTimes = runner._publicMessageTimes.filter(timestamp => now - timestamp < limits.publicWindowMs);
        if (runner._publicMessageTimes.length >= limits.publicMessages) throw new RangeError('Maximal 30 öffentliche Bot-Nachrichten in 15 Sekunden.');
        runner._publicMessageTimes.push(now);
        publish(message);
    };
    bot.sendPublicActionMessage = message => bot.sendPublicMessage('* ' + message);
    bot.sendPrivateMessage = (message, ...recipients) => {
        recipients.flat().forEach(user => {
            if (!user || typeof user.getNick !== 'function') throw new TypeError('Private Empfänger müssen User sein.');
            if (runner.eventHandler && runner.eventHandler.onPrivateMessage) runner.eventHandler.onPrivateMessage(bot.getNick(), user.getNick(), message);
        });
    };
    bot.transferKnuddel = (user, amount, options = {}) => runner.virtualServices.transfer(bot, user, amount, options.displayReasonText, options);
    bot.destroyKnuddel = (amount, reason, options = {}) => runner.virtualServices.transfer(bot, bot, amount, reason, options, false, true);
}

function configureContext(runner, context) {
    const server = context.KnuddelsServer;
    const originalHtml = context.HTMLFile;
    const loadPrototype = context.LoadConfiguration.prototype;
    ['BackgroundColor', 'BackgroundImage', 'Text', 'LoadingIndicatorImage', 'ForegroundColor', 'Enabled'].forEach(name => {
        loadPrototype['set' + name] = function(value) {
            if (name.endsWith('Color')) value = value && typeof value.asHexString === 'function' ? value.asHexString() : String(value);
            this['_' + name] = name === 'Enabled' ? !!value : String(value);
        };
        loadPrototype['get' + name] = function() { return this['_' + name]; };
    });
    context.HTMLFile = function HTMLFile(assetPath, pageData) {
        if (typeof assetPath !== 'string' || !assetPath || path.isAbsolute(assetPath) || assetPath.replace(/\\/g, '/').split('/').includes('..')) {
            throw new TypeError('HTMLFile benötigt einen relativen Pfad innerhalb von www.');
        }
        this._assetPath = assetPath;
        this._pageData = jsonCopy(pageData === undefined ? {} : pageData, 'pageData');
    };
    context.HTMLFile.prototype = originalHtml.prototype;
    ['Popup', 'Overlay', 'Headerbar', 'Global'].forEach(mode => {
        context.AppContent[mode.toLowerCase() + 'Content'] = (html, width, height) =>
            runner.contentSessions.create(context, html, mode, mode === 'Headerbar' ? undefined : width, mode === 'Headerbar' ? width : height);
    });
    context.KnuddelAmount = function KnuddelAmount(value) { this._value = cents(value === undefined ? 0 : value) / 100; };
    context.KnuddelAmount.fromKnuddel = value => new context.KnuddelAmount(value);
    context.KnuddelAmount.fromCents = value => {
        if (!Number.isSafeInteger(value)) throw new TypeError('Knuddel-Cents müssen eine Ganzzahl sein.');
        return new context.KnuddelAmount(value / 100);
    };
    context.KnuddelAmount.prototype = {
        asNumber() { return this._value; }, getKnuddelCents() { return cents(this._value); },
        negate() { return new context.KnuddelAmount(-this._value); }, isNegative() { return this._value < 0; },
        toString() { return this._value + ' Knuddel'; }
    };
    server.getExternalServerAccess = () => runner.externalServerAccess;
    runner.localPayments.configure(context);
    server.createKnuddelPot = () => runner.compatibility.unsupported('KnuddelsServer.createKnuddelPot');
    server.getKnuddelPot = () => runner.compatibility.unsupported('KnuddelsServer.getKnuddelPot');
    server.getAllKnuddelPots = () => runner.compatibility.unsupported('KnuddelsServer.getAllKnuddelPots');
    const own = server.getAppAccess().getOwnInstance();
    own.sendAppEvent = (...args) => runner.compatibility.unsupported('OwnAppInstance.sendAppEvent');
    ['updateAppFiles', 'updateApp', 'stopApp', 'invalidateClientCache'].forEach(name => {
        own[name] = () => runner.compatibility.unsupported('OwnAppInstance.' + name);
    });
    configureGlobalApps(runner, context);
    const profileEntries = new Map();
    const profileAccess = server.getAppProfileEntryAccess();
    profileAccess.getAllProfileEntries = () => Array.from(profileEntries.values());
    profileAccess.getAppProfileEntry = key => profileEntries.get(key) || null;
    profileAccess.createOrUpdateEntry = (toplist, displayType) => {
        const key = toplist.getUserPersistenceNumberKey();
        const entry = { getKey: () => key, getToplist: () => toplist, getDisplayType: () => displayType };
        profileEntries.set(key, entry); return entry;
    };
    profileAccess.removeEntry = entry => profileEntries.delete(typeof entry === 'string' ? entry : entry.getKey());
    runner.persistenceQueries.configure(context);
    runner.toplistRuntime.configure(context);
    runner.diceRuntime.configure(context);
    runner.userScenarios.configureChannel(context);
    server.getUserAccess().isUserDeleted = id => runner.virtualServices.state.deleted.includes(id);
    const wrapTimer = repeating => (callback, delay, ...args) => {
        if (runner._stopped) throw new Error('Die App wurde heruntergefahren.');
        let id;
        id = (repeating ? setInterval : setTimeout)(() => {
            if (!repeating) runner._timers.delete(id);
            if (runner._stopped) return;
            try { callback(...args); } catch (error) { runner._log('error', 'Fehler im App-Timer: ' + error.message); }
        }, delay);
        runner._timers.set(id, repeating); return id;
    };
    server.setTimeout = context.setTimeout = wrapTimer(false);
    server.setInterval = context.setInterval = wrapTimer(true);
    server.clearTimeout = context.clearTimeout = id => { clearTimeout(id); runner._timers.delete(id); };
    server.clearInterval = context.clearInterval = id => { clearInterval(id); runner._timers.delete(id); };
    context.console = Object.fromEntries(['log', 'info', 'warn', 'error', 'debug'].map(level => [level, (...args) => {
        runner.compatibility.notice('server-console', 'console ist auf dem echten AppServer nicht verfügbar. Verwende den Knuddels-Logger.');
        runner._log(level === 'log' ? 'info' : level, ...args);
    }]));
    // Leere Methoden dürfen keine unsichtbaren Erfolge mehr erzeugen.
    const checkStubs = (object, name) => {
        if (!object) return;
        Object.keys(object).forEach(key => {
            const value = object[key];
            if (typeof value === 'function' && /\{\s*\}$/.test(Function.prototype.toString.call(value))) {
                object[key] = () => runner.compatibility.unsupported(name + '.' + key);
            }
        });
    };
    [context.UserPersistenceNumbers, context.UserPersistenceStrings, context.UserPersistenceObjects, own,
        server.getAppInfo(), server.getChannel(), server].forEach((object, index) => checkStubs(object,
        ['UserPersistenceNumbers', 'UserPersistenceStrings', 'UserPersistenceObjects', 'OwnAppInstance', 'AppInfo', 'Channel', 'KnuddelsServer'][index]));
    runner.cluster.configure(runner, context);
    return context;
}

function shutdown(runner) {
    if (runner._stopped) return;
    runner._stopped = true;
    runner.cluster.onShutdown(runner);
    for (const [id, repeating] of runner._timers) (repeating ? clearInterval : clearTimeout)(id);
    runner._timers.clear();
    runner.externalServerAccess.shutdown();
    Array.from(runner.sessions.values()).forEach(session => session.remove());
}

function deleteUser(runner, nick) {
    const user = runner.onlineUsers.get(nick);
    if (!user) throw new Error('Nutzer wurde nicht gefunden.');
    runner.userLeave(nick);
    const id = user.getUserId();
    runner.virtualServices.hook('onUserDeleted', id, user.getPersistence());
    const deletedStore = runner._getUserPersistence(id);
    deletedStore.numbers = {}; deletedStore.strings = {}; deletedStore.objects = {};
    delete runner.userPersistences[id];
    delete runner.virtualServices.state.balances[id];
    delete runner.virtualServices.state.quests[id];
    delete runner.virtualServices.state.views[id];
    delete runner.virtualServices.state.profiles[id];
    delete runner.virtualServices.state.dailyLimits[id];
    delete runner.virtualServices.state.dailySpend[id];
    delete runner.virtualServices.state.paymentResults[id];
    delete runner.virtualServices.state.loyalty[id];
    delete runner.virtualServices.state.favorites[id];
    delete runner.virtualServices.state.totals[id];
    runner.virtualServices.state.purchases = runner.virtualServices.state.purchases.filter(purchase => purchase.userId !== id);
    Object.values(runner.virtualServices.state.numberOrder || {}).forEach(order => { delete order[id]; });
    runner.virtualServices.state.deleted.push(id);
    runner.virtualServices.save();
    fs.rmSync(path.join(runner.persistenceDir, 'user_' + id + '.json'), { force: true });
    runner.onlineUsers.delete(nick);
    delete runner.userIdMap[nick];
    runner._saveUserIdMap();
}

module.exports = { initialize, configureUser, configureBot, configureContext, shutdown, deleteUser };
