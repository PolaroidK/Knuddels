/**
 * AppRunner - Lädt und führt eine Knuddels UserApp in einer Node.js VM aus.
 * Stellt die komplette Knuddels-API als Stubs bereit.
 */

const vm = require('vm');
const fs = require('fs');
const path = require('path');
const { pruefeRhinoKompatibilitaet } = require('./rhinoPruefung');
const compatibilityRuntime = require('./compatibilityRuntime');
const { limits, jsonCopy, eventData: validateEvent, matchesPattern, cents } = require('./compatibilityPolicy');

class AppRunner {
    constructor(appDir, appConfig, options) {
        this.appDir = appDir;
        this.appConfig = appConfig;
        this.options = options || {};
        this.eventHandler = null;

        // State
        this.onlineUsers = new Map(); // nick -> EmulatedUser
        this.appInstance = null;      // The App object after executing main.js
        this.chatCommands = {};       // registered chatCommands

        // Nicklist Icons: nick -> [{ imagePath, imageWidth }]
        this.nicklistIcons = new Map();

        // Persistence
        // Published UserApps all live in a directory named "dist".  Using
        // that basename would make their emulator persistence collide, so
        // scope it to the configured Knuddels app name instead.
        const persistenceNamespace = String(appConfig.appName || path.basename(appDir))
            .trim()
            .replace(/[^a-z0-9]+/gi, '-')
            .replace(/^-+|-+$/g, '') || 'app';
        // In a packaged desktop application __dirname points into Program
        // Files, which is intentionally not writable for normal users.  The
        // desktop launcher therefore supplies a durable per-user root.  Keep
        // the repository-local directory as the CLI fallback so existing
        // development workflows keep working unchanged.
        const persistenceRoot = require('./runtimePaths').runtimeDataRoot(this.options.persistenceRoot);
        this.persistenceDir = path.join(persistenceRoot, persistenceNamespace);
        if (!fs.existsSync(this.persistenceDir)) {
            fs.mkdirSync(this.persistenceDir, { recursive: true });
        }

        // App Persistence (global)
        this.appPersistence = this._loadPersistence('_app');

        // User Persistence: userId -> data
        this.userPersistences = {};

        // Toplist data
        this.toplists = {};

        // AppContentSessions
        this.sessionCounter = 0;
        this.sessions = new Map(); // sessionId -> session info

        // User ID counter
        this.userIdCounter = 100;
        this.userIdMap = {}; // nick -> userId (persisted)
        this._loadUserIdMap();

        // Context for VM
        this.vmContext = null;
        this.rhinoWarnings = [];
        compatibilityRuntime.initialize(this);
    }

    setEventHandler(handler) {
        this.eventHandler = handler;
    }

    // --- Persistence Helpers ---
    _loadPersistence(key) {
        const filePath = path.join(this.persistenceDir, `${key}.json`);
        try {
            if (fs.existsSync(filePath)) {
                return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
            }
        } catch (e) { /* ignore */ }
        return { strings: {}, numbers: {}, objects: {} };
    }

    _savePersistence(key, data) {
        this._checkDatabaseQuota(new Map([[key, data]]));
        this._writePersistenceFile(key, data);
    }

    _writePersistenceFile(key, data) {
        const filePath = path.join(this.persistenceDir, `${key}.json`);
        const temporaryPath = filePath + '.tmp';
        fs.writeFileSync(temporaryPath, JSON.stringify(data, null, 2), 'utf-8');
        fs.renameSync(temporaryPath, filePath);
    }

    _databaseSize(overrides = new Map()) {
        const names = new Set(fs.readdirSync(this.persistenceDir).filter(name => /^(user_\d+|_app)\.json$/.test(name)).map(name => name.slice(0, -5)));
        overrides.forEach((data, name) => names.add(name));
        return Array.from(names).reduce((size, name) => size + (overrides.has(name)
            ? Buffer.byteLength(JSON.stringify(overrides.get(name), null, 2))
            : fs.statSync(path.join(this.persistenceDir, name + '.json')).size), 0);
    }

    _checkDatabaseQuota(overrides) {
        const limit = this.virtualServices ? this.virtualServices.state.settings.databaseFileSizeLimit : 10000000;
        const projected = this._databaseSize(overrides);
        if (projected > limit && projected >= this._databaseSize()) throw new RangeError('Das lokale Datenbanklimit von ' + limit + ' Bytes ist überschritten.');
    }

    _loadUserIdMap() {
        const filePath = path.join(this.persistenceDir, '_userids.json');
        try {
            if (fs.existsSync(filePath)) {
                const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
                this.userIdMap = data.map || {};
                this.userIdCounter = data.counter || 100;
            }
        } catch (e) { /* ignore */ }
    }

    _saveUserIdMap() {
        const filePath = path.join(this.persistenceDir, '_userids.json');
        fs.writeFileSync(filePath, JSON.stringify({ map: this.userIdMap, counter: this.userIdCounter }, null, 2), 'utf-8');
    }

    _getUserId(nick) {
        if (!Object.hasOwn(this.userIdMap, nick)) {
            Object.defineProperty(this.userIdMap, nick, { value: this.userIdCounter++, enumerable: true, writable: true, configurable: true });
            this._saveUserIdMap();
        }
        return this.userIdMap[nick];
    }

    _normalizeRoles(roles) {
        // A boolean is the legacy AppManager/AppDeveloper argument. Keep it
        // working for integrations that call the runtime directly.
        if (typeof roles === 'boolean') {
            return { isAppManager: roles, isChannelModerator: false };
        }

        return {
            isAppManager: !!(roles && roles.isAppManager),
            isChannelModerator: !!(roles && roles.isChannelModerator)
        };
    }

    _getUserPersistence(userId) {
        if (!this.userPersistences[userId]) {
            this.userPersistences[userId] = this._loadPersistence(`user_${userId}`);
        }
        return this.userPersistences[userId];
    }

    _saveUserPersistence(userId) {
        if (this.virtualServices && this.virtualServices.state.deleted.includes(userId)) throw new Error('Persistenz eines gelöschten Nutzers ist nicht mehr beschreibbar.');
        if (this.userPersistences[userId]) {
            this._savePersistence(`user_${userId}`, this.userPersistences[userId]);
        }
    }

    // --- Logger ---
    _log(level, ...args) {
        const message = args.map(a => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' ');
        if ((level === 'error' || level === 'fatal') && this.runtimeErrors) {
            this.runtimeErrors.push({ level, message, timestamp: new Date().toISOString() });
            if (this.runtimeErrors.length > 100) this.runtimeErrors.shift();
        }
        if (this.eventHandler) {
            this.eventHandler.onLog(level, message);
        }
    }

    // --- Create API Objects ---

    _createPersistenceObject(store, saveCallback) {
        const self = this;
        const commit = action => {
            const previous = jsonCopy(store, 'Persistence-Sicherung');
            try { action(); saveCallback(); }
            catch (error) { store.numbers = previous.numbers; store.strings = previous.strings; store.objects = previous.objects; throw error; }
        };
        return {
            hasString: function(key) { return Object.hasOwn(store.strings, key); },
            setString: function(key, value) {
                if (typeof value !== 'string') throw new TypeError('Persistence-String muss eine Zeichenkette sein.');
                if (value.length > limits.persistenceCharacters) throw new RangeError('Persistence-Eintrag überschreitet 102.400 Zeichen.');
                commit(() => Object.defineProperty(store.strings, key, { value, enumerable: true, writable: true, configurable: true }));
            },
            getString: function(key, defaultValue) {
                return Object.hasOwn(store.strings, key) ? store.strings[key] : (defaultValue !== undefined ? defaultValue : '');
            },
            deleteString: function(key) { commit(() => { delete store.strings[key]; }); },
            hasNumber: function(key) { return Object.hasOwn(store.numbers, key); },
            setNumber: function(key, value) {
                if (typeof value !== 'number' || !Number.isFinite(value)) throw new TypeError('Persistence-Zahl muss endlich sein.');
                commit(() => Object.defineProperty(store.numbers, key, { value, enumerable: true, writable: true, configurable: true }));
            },
            addNumber: function(key, value) {
                this.setNumber(key, this.getNumber(key, 0) + value);
                return store.numbers[key];
            },
            getNumber: function(key, defaultValue) {
                return Object.hasOwn(store.numbers, key) ? store.numbers[key] : (defaultValue !== undefined ? defaultValue : 0);
            },
            deleteNumber: function(key) { commit(() => { delete store.numbers[key]; }); },
            hasObject: function(key) { return Object.hasOwn(store.objects, key); },
            setObject: function(key, object) {
                const value = jsonCopy(object, 'Persistence-Objekt', limits.persistenceCharacters);
                commit(() => Object.defineProperty(store.objects, key, { value, enumerable: true, writable: true, configurable: true }));
            },
            getObject: function(key, defaultValue) {
                if (Object.hasOwn(store.objects, key)) {
                    return JSON.parse(JSON.stringify(store.objects[key]));
                }
                return defaultValue !== undefined ? defaultValue : null;
            },
            deleteObject: function(key) { commit(() => { delete store.objects[key]; }); },
            // AppPersistence extras
            getDatabaseFileSize: function() {
                self.compatibility.notice('local-database-size', 'Datenbankgröße bezeichnet lokale JSON-Dateien; das echte Datenbankformat kann abweichen.', 'info');
                return self._databaseSize();
            },
            getDatabaseFileSizeLimit: function() {
                self.compatibility.notice('local-database-limit', 'Das Datenbanklimit ist ein konfigurierbares lokales Testszenario.', 'info');
                return self.virtualServices.state.settings.databaseFileSizeLimit;
            },
            getStringKeys: function(pattern) {
                return Object.keys(store.strings).filter(k => matchesPattern(k, pattern));
            },
            getNumberKeys: function(pattern) {
                return Object.keys(store.numbers).filter(k => matchesPattern(k, pattern));
            },
            getObjectKeys: function(pattern) {
                return Object.keys(store.objects).filter(k => matchesPattern(k, pattern));
            }
        };
    }

    _createUser(nick, userId, gender, age, isOnline, isBot, roles, clientType, isAgeVerified) {
        const self = this;
        const normalizedRoles = this._normalizeRoles(roles);
        const userPersData = this._getUserPersistence(userId);
        const userPersistence = this._createPersistenceObject(userPersData, () => self._saveUserPersistence(userId));

        // Extend user persistence with deleteAll methods
        userPersistence.deleteAllNumbers = function() {
            const count = Object.keys(userPersData.numbers).length;
            userPersData.numbers = {};
            self._saveUserPersistence(userId);
            return count;
        };
        userPersistence.deleteAllStrings = function() {
            const count = Object.keys(userPersData.strings).length;
            userPersData.strings = {};
            self._saveUserPersistence(userId);
            return count;
        };
        userPersistence.deleteAllObjects = function() {
            const count = Object.keys(userPersData.objects).length;
            userPersData.objects = {};
            self._saveUserPersistence(userId);
            return count;
        };
        userPersistence.deleteAll = function() {
            const count = Object.keys(userPersData.strings).length +
                          Object.keys(userPersData.numbers).length +
                          Object.keys(userPersData.objects).length;
            userPersData.strings = {};
            userPersData.numbers = {};
            userPersData.objects = {};
            self._saveUserPersistence(userId);
            return count;
        };

        const userSessions = [];
        const user = {
            _nick: nick,
            _userId: userId,
            _gender: gender,
            _age: age,
            _isOnline: isOnline,
            _isBot: isBot || false,
            _isAgeVerified: !!isAgeVerified,
            _isAppManager: normalizedRoles.isAppManager,
            _isChannelModerator: normalizedRoles.isChannelModerator,
            // The client type is part of the connection, not a global emulator
            // setting.  Apps frequently branch on this value when deciding
            // which AppContent or layout to send to a user.
            _clientType: clientType || 'Browser',
            _sessions: userSessions,

            getUserId: function() { return userId; },
            getNick: function() { return nick; },
            getAge: function() { return age; },
            getGender: function() {
                return self.vmContext ? self.vmContext.Gender[gender] || self.vmContext.Gender.Unknown : { toString: () => gender };
            },
            getGenderDetailed: function() {
                return self.vmContext ? self.vmContext.GenderDetailed[gender] || self.vmContext.GenderDetailed.Unknown : { toString: () => gender };
            },
            getRegDate: function() { return new Date(2020, 0, 1); },
            getUserStatus: function() {
                return self.vmContext ? self.vmContext.UserStatus.Stammi : { getNumericStatus: () => 2, isAtLeast: () => true };
            },
            getUserType: function() {
                return isBot ?
                    (self.vmContext ? self.vmContext.UserType.AppBot : { toString: () => 'AppBot' }) :
                    (self.vmContext ? self.vmContext.UserType.Human : { toString: () => 'Human' });
            },
            getClientType: function() {
                if (!self.vmContext) return { toString: () => user._clientType };
                return self.vmContext.ClientType[user._clientType] || self.vmContext.ClientType.Browser;
            },
            isConnectedWithK3Client: function() { return true; },
            canShowAppViewMode: function(mode) { return true; },
            canSendAppContent: function(appContent) { return true; },
            isOnlineInChannel: function() { return user._isOnline; },
            isOnline: function() { return user._isOnline; },
            isChannelOwner: function() { return false; },
            isLikingChannel: function() { return false; },
            isChannelCoreUser: function() { return false; },
            isAppManager: function() { return isBot ? true : user._isAppManager; },
            // Preserve the prior emulator behaviour: AppManagers are also
            // AppDevelopers. MCM remains an entirely separate privilege.
            isAppDeveloper: function() { return isBot ? true : user._isAppManager; },
            isMuted: function() { return false; },
            isColorMuted: function() { return false; },
            isLocked: function() { return false; },
            isChannelModerator: function() { return user._isChannelModerator; },
            isEventModerator: function() { return false; },
            isAway: function() { return false; },
            isStreamingVideo: function() { return false; },
            hasProfilePhoto: function() { return false; },
            isProfilePhotoVerified: function() { return false; },
            isAgeVerified: function() { return user._isAgeVerified; },
            isInTeam: function() { return false; },
            exists: function() { return true; },

            getProfileLink: function(displayText) { return displayText || nick; },
            getProfilePhoto: function(w, h) { return ''; },
            getReadme: function() { return ''; },
            getOnlineMinutes: function() { return 1000; },
            getLastOnlineTime: function() { return new Date(); },

            getKnuddelAmount: function() {
                return self._createKnuddelAmount(100);
            },
            getMaxKnuddelToApp: function() {
                return self._createKnuddelAmount(100);
            },
            canTransferKnuddelToApp: function() { return true; },
            transferKnuddelToApp: function(amount, reason, params) {
                self._log('info', `[Knuddel] ${nick} transferiert ${amount.asNumber()} an App: ${reason}`);
                if (params && typeof params.onSuccess === 'function') {
                    try { params.onSuccess(); } catch(e) { self._log('error', `transferKnuddelToApp onSuccess Fehler: ${e.message}`); }
                }
            },

            getPersistence: function() { return userPersistence; },
            getChannelTalkPermission: function() {
                return self.vmContext ? self.vmContext.ChannelTalkPermission.Default : { toString: () => 'Default' };
            },
            getAuthenticityClassification: function() {
                return self.vmContext ? self.vmContext.AuthenticityClassification.Trusted : { getDisplayText: () => 'Trusted' };
            },

            getKnuddelAccount: function() {
                return self._createKnuddelAccount(user);
            },

            getQuestAccess: function() {
                return {
                    solvedQuest: function(key) { self._log('info', `[Quest] ${nick} solved: ${key}`); },
                    getQuests: function() { return []; },
                    hasQuest: function() { return false; },
                    getQuest: function() { return null; },
                    getUser: function() { return user; }
                };
            },

            sendPrivateMessage: function(message) {
                if (self.eventHandler) {
                    self.eventHandler.onPrivateMessage('System', nick, message);
                }
            },
            sendPostMessage: function(topic, text) {
                if (self.eventHandler) {
                    self.eventHandler.onPostMessage('System', nick, topic, text);
                }
            },
            sendEvent: function(type, data) {
                // Send event to all sessions of this user
                userSessions.forEach(s => {
                    if (self.eventHandler) {
                        self.eventHandler.onSessionEvent(nick, s._sessionId, type, data);
                    }
                });
            },

            sendAppContent: function(appContent) {
                return self._sendAppContent(user, appContent);
            },
            getAppContentSessions: function(appViewMode) {
                if (appViewMode) {
                    return userSessions.filter(s => s._viewModeName === (appViewMode._name || appViewMode));
                }
                return [].concat(userSessions);
            },
            getAppContentSession: function(appViewMode) {
                const modeName = appViewMode && appViewMode._name ? appViewMode._name : String(appViewMode);
                for (let i = 0; i < userSessions.length; i++) {
                    if (userSessions[i]._viewModeName === modeName) return userSessions[i];
                }
                return null;
            },

            addNicklistIcon: function(imagePath, imageWidth) {
                self._addNicklistIcon(nick, imagePath, imageWidth || 16);
            },
            removeNicklistIcon: function(imagePath) {
                self._removeNicklistIcon(nick, imagePath);
            },
            triggerDice: function() {},

            equals: function(otherUser) {
                return otherUser && otherUser.getUserId() === userId;
            },
            toString: function() { return nick; }
        };

        compatibilityRuntime.configureUser(this, user);
        return user;
    }

    _createBotUser(nick, userId) {
        const self = this;
        const base = this._createUser(nick, userId, 'Unknown', 0, true, true);

        base.sendPublicMessage = function(message) {
            if (self.eventHandler) {
                self.eventHandler.onPublicMessage(nick, message);
            }
        };
        base.sendPublicActionMessage = function(actionMessage) {
            if (self.eventHandler) {
                self.eventHandler.onPublicMessage(nick, `* ${actionMessage}`);
            }
        };
        base.sendPrivateMessage = function(message, users) {
            if (users && users.length > 0) {
                users.forEach(u => {
                    if (self.eventHandler) {
                        self.eventHandler.onPrivateMessage(nick, u.getNick(), message);
                    }
                });
            }
        };
        base.sendPostMessage = function(topic, text, receivingUser) {
            const toNick = receivingUser ? receivingUser.getNick() : 'all';
            if (self.eventHandler) {
                self.eventHandler.onPostMessage(nick, toNick, topic, text);
            }
        };
        base.transferKnuddel = function(receivingUser, knuddelAmount, params) {
            self._log('info', `[Knuddel] Bot ${nick} → ${receivingUser.getNick()}: ${knuddelAmount.asNumber()}`);
        };
        base.destroyKnuddel = function(knuddelAmount, reason, params) {
            self._log('info', `[Knuddel] Bot ${nick} zerstört ${knuddelAmount.asNumber()}: ${reason}`);
        };

        compatibilityRuntime.configureBot(this, base);
        return base;
    }

    _createKnuddelAmount(value) {
        const self = this;
        value = cents(value) / 100;
        return {
            _value: value,
            asNumber: function() { return value; },
            getKnuddelCents: function() { return Math.round(value * 100); },
            negate: function() { return self._createKnuddelAmount(-value); },
            isNegative: function() { return value < 0; },
            toString: function() { return value + ' Knuddel'; }
        };
    }

    _createKnuddelAccount(user) {
        const self = this;
        return {
            getKnuddelAmount: function() { return self._createKnuddelAmount(100); },
            getKnuddelAmountUsed: function() { return self._createKnuddelAmount(0); },
            getKnuddelAmountUnused: function() { return self._createKnuddelAmount(100); },
            getTotalKnuddelAmountAppToUser: function() { return self._createKnuddelAmount(0); },
            getTotalKnuddelAmountUserToApp: function() { return self._createKnuddelAmount(0); },
            hasEnough: function() { return true; },
            getUser: function() { return user; },
            use: function(amount, reason, params) {
                self._log('info', `[KnuddelAccount] ${user.getNick()} verwendet ${amount.asNumber()}: ${reason}`);
            }
        };
    }

    _sendAppContent(user, appContent) {
        return this.contentSessions.send(user, appContent);
    }

    _buildContext() {
        const self = this;
        const ctx = {};

        // --- Enums ---
        function makeEnum(name, values) {
            const obj = { _name: name, toString: function() { return name; } };
            values.forEach(v => {
                obj[v] = { _name: v, toString: function() { return v; } };
            });
            ctx[name] = obj;
        }

        makeEnum('Gender', ['Male', 'Female', 'Unknown']);
        makeEnum('GenderDetailed', ['Male', 'Female', 'NonBinaryHe', 'NonBinaryShe', 'Unknown']);
        makeEnum('UserStatus', ['Newbie', 'Family', 'Stammi', 'HonoryMember', 'Admin', 'SystemBot', 'Sysadmin']);
        ctx.UserStatus.Newbie.getNumericStatus = () => 0;
        ctx.UserStatus.Family.getNumericStatus = () => 1;
        ctx.UserStatus.Stammi.getNumericStatus = () => 2;
        ctx.UserStatus.HonoryMember.getNumericStatus = () => 3;
        ctx.UserStatus.Admin.getNumericStatus = () => 4;
        ctx.UserStatus.SystemBot.getNumericStatus = () => 5;
        ctx.UserStatus.Sysadmin.getNumericStatus = () => 6;
        Object.values(ctx.UserStatus).forEach(v => {
            if (v && typeof v === 'object' && v.getNumericStatus) {
                v.isAtLeast = function(other) {
                    return (v.getNumericStatus() >= (other.getNumericStatus ? other.getNumericStatus() : 0));
                };
            }
        });

        makeEnum('UserType', ['AppBot', 'SystemBot', 'Human']);
        makeEnum('ClientType', ['Applet', 'Browser', 'Android', 'IOS', 'Offline', 'Web', 'MobileWeb']);
        makeEnum('AppViewMode', ['Overlay', 'Popup', 'Headerbar', 'Global']);
        makeEnum('ToplistDisplayType', ['Label', 'Value', 'LabelAndRank', 'ValueAndRank']);
        makeEnum('ChannelTalkMode', ['Everyone', 'OnlyWithTalkPermission', 'FilteredByModerators']);
        makeEnum('ChannelTalkPermission', ['NotInChannel', 'Default', 'TalkOnce', 'TalkPermanent', 'VIP', 'Moderator']);
        makeEnum('KnuddelPotState', ['Open', 'Sealed', 'Closed']);
        makeEnum('KnuddelTransferDisplayType', ['Public', 'Private', 'Post', 'Silent']);
        makeEnum('AuthenticityClassification', ['ServiceNotAvailable', 'Unknown', 'Trusted', 'VeryTrusted']);
        if (ctx.AuthenticityClassification) {
            Object.values(ctx.AuthenticityClassification).forEach(v => {
                if (v && typeof v === 'object') {
                    v.getDisplayText = function() { return v._name || ''; };
                }
            });
        }
        makeEnum('GlobalAppCategory', ['Action', 'Adventure', 'Puzzle', 'Flirt', 'BoardGame', 'CardGame', 'Useful', 'Quiz', 'RolePlaying', 'Simulation', 'SocialGambling', 'Sport', 'Strategy']);

        // --- KnuddelAmount ---
        ctx.KnuddelAmount = function KnuddelAmount(value) {
            this._value = value || 0;
        };
        ctx.KnuddelAmount.fromKnuddel = function(v) { return new ctx.KnuddelAmount(v); };
        ctx.KnuddelAmount.fromCents = function(v) { return new ctx.KnuddelAmount(v / 100); };
        ctx.KnuddelAmount.prototype.asNumber = function() { return this._value; };
        ctx.KnuddelAmount.prototype.getKnuddelCents = function() { return Math.round(this._value * 100); };
        ctx.KnuddelAmount.prototype.negate = function() { return new ctx.KnuddelAmount(-this._value); };
        ctx.KnuddelAmount.prototype.isNegative = function() { return this._value < 0; };
        ctx.KnuddelAmount.prototype.toString = function() { return this._value + ' Knuddel'; };

        // --- Color ---
        ctx.Color = function Color() {};
        ctx.Color.fromRGB = function(r, g, b) {
            const c = new ctx.Color();
            c._r = r; c._g = g; c._b = b; c._a = 255;
            return c;
        };
        ctx.Color.fromRGBA = function(r, g, b, a) {
            const c = ctx.Color.fromRGB(r, g, b);
            c._a = a;
            return c;
        };
        ctx.Color.fromHexString = function(hex) {
            hex = hex.replace('#', '');
            return ctx.Color.fromRGB(
                parseInt(hex.substr(0, 2), 16),
                parseInt(hex.substr(2, 2), 16),
                parseInt(hex.substr(4, 2), 16)
            );
        };
        ctx.Color.fromNumber = function(val) {
            return ctx.Color.fromRGB((val >> 16) & 255, (val >> 8) & 255, val & 255);
        };
        ctx.Color.prototype.getRed = function() { return this._r || 0; };
        ctx.Color.prototype.getGreen = function() { return this._g || 0; };
        ctx.Color.prototype.getBlue = function() { return this._b || 0; };
        ctx.Color.prototype.getAlpha = function() { return this._a || 255; };
        ctx.Color.prototype.asHexString = function() {
            const hex = (v) => ('0' + v.toString(16)).slice(-2);
            return '#' + hex(this._r || 0) + hex(this._g || 0) + hex(this._b || 0);
        };
        ctx.Color.prototype.toKCode = function() { return this.asHexString(); };
        ctx.Color.prototype.asNumber = function() {
            return ((this._r || 0) << 16) | ((this._g || 0) << 8) | (this._b || 0);
        };

        // --- HTMLFile ---
        ctx.HTMLFile = function HTMLFile(assetPath, pageData) {
            this._assetPath = assetPath;
            this._pageData = pageData || {};
        };
        ctx.HTMLFile.prototype.getAssetPath = function() { return this._assetPath; };
        ctx.HTMLFile.prototype.getPageData = function() { return this._pageData; };

        // --- LoadConfiguration ---
        ctx.LoadConfiguration = function LoadConfiguration() {};
        ctx.LoadConfiguration.prototype.setBackgroundColor = function() {};
        ctx.LoadConfiguration.prototype.setBackgroundImage = function() {};
        ctx.LoadConfiguration.prototype.setText = function() {};
        ctx.LoadConfiguration.prototype.setLoadingIndicatorImage = function() {};
        ctx.LoadConfiguration.prototype.setForegroundColor = function() {};
        ctx.LoadConfiguration.prototype.setEnabled = function() {};

        // --- AppContent ---
        ctx.AppContent = function AppContent() {};
        ctx.AppContent.overlayContent = function(htmlFile, width, height) {
            const ac = new ctx.AppContent();
            ac._htmlFile = htmlFile;
            ac._width = width || 800;
            ac._height = height || 600;
            ac._viewMode = ctx.AppViewMode.Overlay;
            ac._loadConfig = new ctx.LoadConfiguration();
            return ac;
        };
        ctx.AppContent.popupContent = function(htmlFile, width, height) {
            const ac = new ctx.AppContent();
            ac._htmlFile = htmlFile;
            ac._width = width || 800;
            ac._height = height || 600;
            ac._viewMode = ctx.AppViewMode.Popup;
            ac._loadConfig = new ctx.LoadConfiguration();
            return ac;
        };
        ctx.AppContent.globalContent = function(htmlFile, width, height) {
            const ac = new ctx.AppContent();
            ac._htmlFile = htmlFile;
            ac._width = width || 800;
            ac._height = height || 600;
            ac._viewMode = ctx.AppViewMode.Global;
            ac._loadConfig = new ctx.LoadConfiguration();
            return ac;
        };
        ctx.AppContent.headerbarContent = function(htmlFile, height) {
            const ac = new ctx.AppContent();
            ac._htmlFile = htmlFile;
            ac._width = -1; // full width
            ac._height = height || 50;
            ac._viewMode = ctx.AppViewMode.Headerbar;
            ac._loadConfig = new ctx.LoadConfiguration();
            return ac;
        };
        ctx.AppContent.prototype.getAppViewMode = function() { return this._viewMode; };
        ctx.AppContent.prototype.getHTMLFile = function() { return this._htmlFile; };
        ctx.AppContent.prototype.getWidth = function() { return this._width; };
        ctx.AppContent.prototype.getHeight = function() { return this._height; };
        ctx.AppContent.prototype.getLoadConfiguration = function() { return this._loadConfig; };
        ctx.AppContent.prototype.sendEvent = function() {};
        ctx.AppContent.prototype.getUsers = function() { return []; };
        ctx.AppContent.prototype.getSessions = function() { return []; };
        ctx.AppContent.prototype.replaceWithAppContent = function() {};
        ctx.AppContent.prototype.remove = function() {};
        ctx.AppContent.prototype.addCloseListener = function() {};
        ctx.AppContent.prototype.setAllowJFXBrowser = function() {};
        ctx.AppContent.prototype.isAllowJFXBrowser = function() { return false; };
        ctx.AppContent.prototype.setResponsive = function() {};
        ctx.AppContent.prototype.isResponsive = function() { return true; };

        // --- ChannelJoinPermission ---
        ctx.ChannelJoinPermission = {
            accepted: function() { return { _accepted: true }; },
            denied: function(reason) { return { _accepted: false, _reason: reason }; }
        };

        // --- RandomOperations ---
        ctx.RandomOperations = {
            nextInt: function(minOrMax, max) {
                const mn = (max !== undefined) ? minOrMax : 0;
                const mx = (max !== undefined) ? max : minOrMax;
                return Math.floor(Math.random() * (mx - mn + 1)) + mn;
            },
            nextInts: function(minOrMax, max, count, onlyDifferent) {
                const mn = (count !== undefined) ? minOrMax : 0;
                const mx = (count !== undefined) ? max : minOrMax;
                const cnt = count || max;
                const result = [];
                const used = new Set();
                for (let i = 0; i < cnt; i++) {
                    let v;
                    do {
                        v = Math.floor(Math.random() * (mx - mn + 1)) + mn;
                    } while (onlyDifferent && used.has(v) && used.size < (mx - mn + 1));
                    used.add(v);
                    result.push(v);
                }
                return result;
            },
            flipTrue: function(prob) { return Math.random() < prob; },
            getRandomObject: function(arr) { return arr[Math.floor(Math.random() * arr.length)]; },
            shuffleObjects: function(arr) {
                const copy = arr.slice();
                for (let i = copy.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [copy[i], copy[j]] = [copy[j], copy[i]];
                }
                return copy;
            },
            getRandomString: function(length, chars) {
                chars = chars || 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
                let result = '';
                for (let i = 0; i < length; i++) {
                    result += chars.charAt(Math.floor(Math.random() * chars.length));
                }
                return result;
            }
        };

        // --- Dice ---
        ctx.Dice = function Dice(count, value) {
            if (value === undefined) { this._count = 1; this._sides = count; }
            else { this._count = count; this._sides = value; }
        };
        ctx.Dice.prototype.getAmount = function() { return this._count; };
        ctx.Dice.prototype.getNumberOfSides = function() { return this._sides; };

        ctx.DiceConfigurationFactory = function DiceConfigurationFactory() {
            this._dices = [];
            this._openThrow = false;
            this._privateThrow = false;
        };
        ctx.DiceConfigurationFactory.prototype.addDice = function(d) { this._dices.push(d); };
        ctx.DiceConfigurationFactory.prototype.computeCurrentDiceCount = function() {
            return this._dices.reduce((s, d) => s + d.getAmount(), 0);
        };
        ctx.DiceConfigurationFactory.prototype.setUseOpenThrow = function(v) { this._openThrow = v; };
        ctx.DiceConfigurationFactory.prototype.setUseOpenThrows = function(v) { this._openThrow = v; };
        ctx.DiceConfigurationFactory.prototype.setShouldUsePrivateThrow = function(v) { this._privateThrow = v; };
        ctx.DiceConfigurationFactory.prototype.getDiceConfiguration = function() {
            return {
                _dices: this._dices,
                _open: this._openThrow,
                _private: this._privateThrow,
                isUsingOpenThrow: function() { return this._open; },
                isUsingPrivateThrow: function() { return this._private; },
                getDices: function() { return this._dices; },
                equals: function(o) { return false; },
                getChatCommand: function() { return '/dice'; },
                toString: function() { return 'DiceConfig'; }
            };
        };
        ctx.DiceConfigurationFactory.fromString = function(str) {
            return new ctx.DiceConfigurationFactory().getDiceConfiguration();
        };

        // --- BotUser ---
        const botUser = this._createBotUser(this.appConfig.appName || 'AppBot', 1);

        // --- Channel ---
        const channelObj = {
            getChannelName: function() { return self.appConfig.appName || 'Emulator-Channel'; },
            getRootChannelName: function() { return self.appConfig.appName || 'Emulator-Channel'; },
            getOnlineUsers: function(userType) {
                const users = [];
                self.onlineUsers.forEach((u) => {
                    if (!u._isOnline) return;
                    if (!userType || userType._name === 'Human') {
                        users.push(u);
                    }
                });
                if (!userType || userType._name === 'AppBot') {
                    users.push(botUser);
                }
                return users;
            },
            isVideoChannel: function() { return false; },
            getVideoChannelData: function() { return { getStreamingVideoUsers: () => [] }; },
            getTalkMode: function() { return ctx.ChannelTalkMode.Everyone; },
            getAllUsersWithTalkPermission: function() { return []; },
            isVisible: function() { return true; },
            getChannelConfiguration: function() {
                return {
                    getChannelRights: function() {
                        return {
                            getChannelOwners: function() { return []; },
                            getChannelModerators: function() { return []; },
                            getEventModerators: function() { return []; }
                        };
                    },
                    getChannelInformation: function() {
                        return {
                            getTopic: function() { return 'Emulator Channel'; },
                            setTopic: function() {}
                        };
                    }
                };
            },
            getChannelRestrictions: function() {
                return {
                    getMutedUsers: function() { return []; },
                    getColorMutedUsers: function() { return []; },
                    getLockedUsers: function() { return []; }
                };
            },
            getChannelDesign: function() {
                return {
                    getDefaultFontSize: function() { return 14; },
                    getDefaultFontColor: function() { return ctx.Color.fromRGB(0, 0, 0); },
                    getBackgroundColor: function() { return ctx.Color.fromRGB(255, 255, 255); }
                };
            }
        };

        // --- Logger ---
        const loggerObj = {
            debug: function(...args) { self._log('debug', args.join(' ')); },
            info: function(...args) { self._log('info', args.join(' ')); },
            warn: function(...args) { self._log('warn', args.join(' ')); },
            error: function(...args) { self._log('error', args.join(' ')); },
            fatal: function(...args) { self._log('fatal', args.join(' ')); }
        };
        ctx.Logger = function Logger() {};
        Object.assign(ctx.Logger.prototype, loggerObj);

        // --- ToplistAccess ---
        const toplistAccess = {
            getAllToplists: function() { return Object.values(self.toplists); },
            getToplist: function(key) { return self.toplists[key] || null; },
            removeToplist: function(tl) { delete self.toplists[tl._key]; },
            createOrUpdateToplist: function(key, displayName, params) {
                var labelMapping = params && params.labelMapping ? params.labelMapping : null;
                const toplist = {
                    _key: key,
                    _displayName: displayName,
                    _ascending: params && params.ascending !== undefined ? params.ascending : false,
                    _labelMapping: labelMapping,
                    _rankChangeListeners: [],
                    getUserPersistenceNumberKey: function() { return key; },
                    getDisplayName: function() { return displayName; },
                    getChatCommand: function() { return '/toplist ' + key; },
                    getLabel: function(userOrId) {
                        if (!labelMapping) return displayName;
                        var user = (typeof userOrId === 'object') ? userOrId : null;
                        if (!user) return displayName;
                        var points = user.getPersistence().getNumber(key, 0);
                        var thresholds = Object.keys(labelMapping).map(Number).sort(function(a, b) { return a - b; });
                        var label = displayName;
                        for (var i = 0; i < thresholds.length; i++) {
                            if (points >= thresholds[i]) {
                                label = labelMapping[thresholds[i]];
                            }
                        }
                        return label;
                    },
                    addLabelChangeListener: function() {},
                    removeLabelChangeListener: function() {},
                    addRankChangeListener: function(listener) {
                        this._rankChangeListeners.push(listener);
                    },
                    removeRankChangeListener: function(listener) {
                        var idx = this._rankChangeListeners.indexOf(listener);
                        if (idx >= 0) this._rankChangeListeners.splice(idx, 1);
                    }
                };
                self.toplists[key] = toplist;
                return toplist;
            }
        };

        // --- AppProfileEntryAccess ---
        const appProfileEntryAccess = {
            getAllProfileEntries: function() { return []; },
            getAppProfileEntry: function() { return null; },
            createOrUpdateEntry: function(toplist, displayType) {
                return {
                    getKey: function() { return toplist.getUserPersistenceNumberKey(); },
                    getDisplayType: function() { return displayType; },
                    getToplist: function() { return toplist; }
                };
            },
            removeEntry: function() {}
        };

        // --- AppPersistence ---
        const appPersObj = this._createPersistenceObject(this.appPersistence, () => {
            self._savePersistence('_app', self.appPersistence);
        });

        // --- UserAccess ---
        const userAccess = {
            getUserId: function(nick) { return self._getUserId(nick); },
            exists: function(nick) { return Object.hasOwn(self.userIdMap, nick); },
            isUserDeleted: function(userId) { return false; },
            mayAccess: function(userId) { return true; },
            getUserById: function(userId) {
                // Find online user by id
                for (const [nick, user] of self.onlineUsers) {
                    if (user.getUserId() === userId) return user;
                }
                // Create offline user
                for (const [nick, id] of Object.entries(self.userIdMap)) {
                    if (id === userId) return self._createUser(nick, userId, 'Unknown', 25, false, false);
                }
                return null;
            },
            getNick: function(userId) {
                for (const [nick, id] of Object.entries(self.userIdMap)) {
                    if (id === userId) return nick;
                }
                return null;
            },
            getAccessibleUserCount: function() { return Object.keys(self.userIdMap).length; },
            eachAccessibleUser: function(callback, params) {
                for (const [nick, id] of Object.entries(self.userIdMap)) {
                    // Apps must see the same role-bearing object through
                    // UserAccess as they do in join and command callbacks.
                    const user = self.onlineUsers.get(nick) ||
                        self._createUser(nick, id, 'Unknown', 25, false, false);
                    callback(user);
                }
            }
        };

        // --- UserPersistenceNumbers ---
        ctx.UserPersistenceNumbers = {
            getSum: function(key) {
                let sum = 0;
                for (const [uid, data] of Object.entries(self.userPersistences)) {
                    if (data.numbers[key] !== undefined) sum += data.numbers[key];
                }
                return sum;
            },
            deleteAll: function(key) {
                let count = 0;
                for (const [uid, data] of Object.entries(self.userPersistences)) {
                    if (data.numbers[key] !== undefined) { delete data.numbers[key]; count++; }
                }
                return count;
            },
            getCount: function(key, params) {
                let count = 0;
                for (const [uid, data] of Object.entries(self.userPersistences)) {
                    if (data.numbers[key] !== undefined) count++;
                }
                return count;
            },
            updateKey: function(oldKey, newKey) { return 0; },
            updateValue: function(key, oldVal, newVal) { return 0; },
            addNumber: function(key, value, params) { return 0; },
            getSortedEntries: function(key, params) {
                // Collect values: disk-persisted data for all known users,
                // overlaid with current in-memory session data (more up-to-date).
                // This matches what /apptop (getToplistRankings) reads.
                const entryMap = new Map(); // userId -> value

                for (const [nick, userId] of Object.entries(self.userIdMap)) {
                    let data;
                    try { data = self._loadPersistence('user_' + userId); } catch (e) { continue; }
                    if (data && data.numbers && data.numbers[key] !== undefined) {
                        entryMap.set(userId, data.numbers[key]);
                    }
                }
                for (const [uid, data] of Object.entries(self.userPersistences)) {
                    if (data.numbers[key] !== undefined) {
                        const userId = parseInt(uid.replace('user_', ''));
                        entryMap.set(userId, data.numbers[key]);
                    }
                }

                const entries = [];
                for (const [userId, value] of entryMap) {
                    entries.push({
                        _userId: userId,
                        _value: value,
                        getUser: function() { return userAccess.getUserById(this._userId); },
                        getValue: function() { return this._value; },
                        getRank: function() { return 0; },
                        getPosition: function() { return 0; }
                    });
                }
                const asc = params && params.ascending;
                entries.sort((a, b) => asc ? a._value - b._value : b._value - a._value);
                // count: -1 means "all entries" — only slice for positive limits
                if (params && params.count > 0) return entries.slice(0, params.count);
                return entries;
            },
            getSortedEntriesAdjacent: function() { return []; },
            getPosition: function(key, user, params) {
                var sorted = ctx.UserPersistenceNumbers.getSortedEntries(key, params);
                for (var i = 0; i < sorted.length; i++) {
                    var u = sorted[i].getUser();
                    if (u && u.getUserId() === user.getUserId()) return i + 1;
                }
                return 0;
            },
            getRank: function(key, user, params) {
                return ctx.UserPersistenceNumbers.getPosition(key, user, params);
            },
            each: function(key, callback, params) {
                for (const [uid, data] of Object.entries(self.userPersistences)) {
                    if (data.numbers[key] !== undefined) {
                        const userId = parseInt(uid);
                        const user = userAccess.getUserById(userId);
                        if (user) callback(user, data.numbers[key]);
                    }
                }
            },
            getUserIdsByKey: function(key, cb) { cb([]); },
            getNicksByKey: function(key, cb) { cb([]); },
            getAllKeys: function(filterKey) { return []; }
        };

        // --- UserPersistenceStrings ---
        ctx.UserPersistenceStrings = {
            exists: function(key, value, ignoreCase) { return false; },
            deleteAll: function(key) { return 0; },
            getAllKeys: function(filterKey) { return []; },
            each: function(key, callback, params) {},
            getUserIdsByKey: function(key, cb) { cb([]); },
            getNicksByKey: function(key, cb) { cb([]); }
        };

        // --- UserPersistenceObjects ---
        // Sammelt alle User, deren Persistenz ein Objekt unter `key` hat:
        // Disk-Daten aller bekannten User, überlagert mit In-Memory-Daten
        // (aktueller, z.B. nach setObject/deleteObject in dieser Session).
        const collectObjectKeyUsers = (key) => {
            const found = new Map(); // userId -> nick
            for (const [nick, userId] of Object.entries(self.userIdMap)) {
                let data;
                try { data = self._loadPersistence('user_' + userId); } catch (e) { continue; }
                if (data && data.objects && data.objects[key] !== undefined) {
                    found.set(userId, nick);
                }
            }
            for (const [uid, data] of Object.entries(self.userPersistences)) {
                const userId = parseInt(String(uid).replace('user_', ''));
                if (data.objects && data.objects[key] !== undefined) {
                    if (!found.has(userId)) {
                        const nick = Object.keys(self.userIdMap).find(n => self.userIdMap[n] === userId);
                        found.set(userId, nick || String(userId));
                    }
                } else {
                    found.delete(userId); // im Speicher gelöscht
                }
            }
            return found;
        };
        ctx.UserPersistenceObjects = {
            deleteAll: function(key) { return 0; },
            getAllKeys: function(filterKey) { return []; },
            each: function(key, callback, params) {},
            getUserIdsByKey: function(key, cb) { cb(Array.from(collectObjectKeyUsers(key).keys())); },
            getNicksByKey: function(key, cb) { cb(Array.from(collectObjectKeyUsers(key).values())); }
        };

        // --- AppInfo ---
        const appInfo = {
            getAppUid: function() { return 1; },
            getRootAppUid: function() { return 1; },
            getAppName: function() { return self.appConfig.appName || 'TestApp'; },
            getAppVersion: function() { return self.appConfig.appVersion || '1.0'; },
            getAppId: function() { return 'emulator_' + (self.appConfig.appName || 'app'); },
            getAppKey: function() { return 'emulator_key'; },
            getAppDeveloper: function() { return botUser; },
            getAppManagers: function() { return []; },
            updateApp: function() {},
            stopApp: function() {},
            getTaxRate: function() { return 0; },
            getTotalTaxKnuddelAmount: function() { return new ctx.KnuddelAmount(0); },
            getMaxPayoutKnuddelAmount: function() { return new ctx.KnuddelAmount(999999); },
            requestKnuddelDebts: function(cb) { cb(new ctx.KnuddelAmount(0)); }
        };

        // --- AppAccess ---
        const ownAppInstance = {
            getAppInfo: function() { return appInfo; },
            sendAppEvent: function() {},
            isRootInstance: function() { return true; },
            getRootInstance: function() { return ownAppInstance; },
            getAllInstances: function() { return [ownAppInstance]; },
            getStartDate: function() { return new Date(); },
            getRegisteredChatCommandNames: function() { return Object.keys(self.chatCommands); },
            getChannelName: function() { return channelObj.getChannelName(); },
            updateAppFiles: function() { return []; },
            invalidateClientCache: function() {},
            updateApp: function() { return 0; },
            cancelUpdateApp: function() { return false; },
            stopApp: function() {},
            getOnlineUsers: function() { return channelObj.getOnlineUsers(); }
        };

        const globalAppInstances = {};
        // Für den Emulator zugänglich machen (Menü "Apps und Spiele" + Start).
        self._globalAppInstances = globalAppInstances;

        // Die (max. eine) offene Global-Session eines Users finden.
        function findGlobalSession(user) {
            if (!user || !user._sessions) return null;
            for (let i = 0; i < user._sessions.length; i++) {
                if (user._sessions[i]._viewModeName === 'Global') return user._sessions[i];
            }
            return null;
        }

        const appAccess = {
            getOwnInstance: function() { return ownAppInstance; },
            getAllRunningAppsInChannel: function(includeSelf) {
                return includeSelf ? [ownAppInstance] : [];
            },
            getRunningAppInChannel: function(appId) { return null; },
            registerGlobalApp: function(config) {
                const id = config.getId ? config.getId() : config._id;
                const inst = {
                    _config: config,
                    setAppConfig: function(c) { this._config = c; },
                    getAppConfig: function() { return this._config; },
                    getOpenSlashCommand: function() { return '/openapp ' + id; },
                    getOpenAppChatCommand: function() { return '/openapp ' + id; },
                    getAddAsFavoriteChatCommand: function() { return '/fav ' + id; },
                    getRemoveAsFavoriteChatCommand: function() { return '/unfav ' + id; },
                    hasAsFavorite: function() { return false; },
                    // Öffnet/aktualisiert die GlobalApp: ruft den openRequestHandler
                    // (state-aware: Lobby vs. Spielfenster) und rendert das Ergebnis.
                    // Existiert schon eine Global-Session, wird ihr Inhalt ersetzt
                    // (Lobby<->Spiel-Wechsel via openGlobalApp(user,true)), sonst neu
                    // geöffnet.
                    openGlobalApp: function(user, force) {
                        const handler = config.getOpenRequestHandler ? config.getOpenRequestHandler() : null;
                        if (!handler) return null;
                        const appContent = handler(user);
                        if (!appContent) return null;
                        const existing = findGlobalSession(user);
                        if (existing && existing._appContent && existing._appContent.replaceWithAppContent) {
                            existing._appContent.replaceWithAppContent(appContent);
                        } else {
                            self._sendAppContent(user, appContent);
                        }
                        return appContent;
                    },
                    getActiveSessions: function() {
                        const out = [];
                        self.onlineUsers.forEach(function(u) {
                            const s = findGlobalSession(u);
                            if (s) out.push(s);
                        });
                        return out;
                    },
                    getActiveSession: function(userId) {
                        let found = null;
                        self.onlineUsers.forEach(function(u) {
                            if (found) return;
                            const uid = u.getUserId ? u.getUserId() : null;
                            if (uid === userId) found = findGlobalSession(u);
                        });
                        return found;
                    },
                    closeActiveSessions: function() {
                        self.onlineUsers.forEach(function(u) {
                            const s = findGlobalSession(u);
                            if (s && s.remove) s.remove();
                        });
                    }
                };
                globalAppInstances[id] = inst;
                return inst;
            },
            unregisterGlobalApp: function(id) {
                const inst = globalAppInstances[id];
                delete globalAppInstances[id];
                return inst || null;
            },
            getGlobalAppInstance: function(id) { return globalAppInstances[id] || null; },
            getAllGlobalAppInstances: function() { return Object.values(globalAppInstances); }
        };

        // --- GlobalAppConfig ---
        ctx.GlobalAppConfig = function GlobalAppConfig(globalAppId, displayName, openRequestHandler) {
            this._id = globalAppId;
            this._displayName = displayName;
            this._openRequestHandler = openRequestHandler;
            this._imagePath = '';
            this._featuredImagePath = '';
            this._featuredCardColor = null;
            this._minStatus = ctx.UserStatus.Newbie;
            this._minRegDays = 0;
            this._minAge = 0;
            this._maxAge = 200;
            this._allowedGenders = [];
            this._restrictToOneIp = false;
            this._allowedUserIds = [];
            this._blockedUserIds = [];
            this._sessionOpenedCallback = null;
            this._categories = [];
            this._showDeveloper = false;
        };
        ctx.GlobalAppConfig.prototype.getId = function() { return this._id; };
        ctx.GlobalAppConfig.prototype.getDisplayName = function() { return this._displayName; };
        ctx.GlobalAppConfig.prototype.setDisplayName = function(v) { this._displayName = v; };
        ctx.GlobalAppConfig.prototype.getImagePath = function() { return this._imagePath; };
        ctx.GlobalAppConfig.prototype.setImagePath = function(v) { this._imagePath = v; };
        ctx.GlobalAppConfig.prototype.getFeaturedImagePath = function() { return this._featuredImagePath; };
        ctx.GlobalAppConfig.prototype.setFeaturedImagePath = function(v) { this._featuredImagePath = v; };
        ctx.GlobalAppConfig.prototype.getFeaturedCardColor = function() { return this._featuredCardColor; };
        ctx.GlobalAppConfig.prototype.setFeaturedCardColor = function(v) { this._featuredCardColor = v; };
        ctx.GlobalAppConfig.prototype.getMinStatus = function() { return this._minStatus; };
        ctx.GlobalAppConfig.prototype.setMinStatus = function(v) { this._minStatus = v; };
        ctx.GlobalAppConfig.prototype.getMinRegDays = function() { return this._minRegDays; };
        ctx.GlobalAppConfig.prototype.setMinRegDays = function(v) { this._minRegDays = v; };
        ctx.GlobalAppConfig.prototype.getMinAge = function() { return this._minAge; };
        ctx.GlobalAppConfig.prototype.setMinAge = function(v) { this._minAge = v; };
        ctx.GlobalAppConfig.prototype.getMaxAge = function() { return this._maxAge; };
        ctx.GlobalAppConfig.prototype.setMaxAge = function(v) { this._maxAge = v; };
        ctx.GlobalAppConfig.prototype.getAllowedGenders = function() { return this._allowedGenders; };
        ctx.GlobalAppConfig.prototype.setAllowedGenders = function(v) { this._allowedGenders = v; };
        ctx.GlobalAppConfig.prototype.isRestrictToOneIp = function() { return this._restrictToOneIp; };
        ctx.GlobalAppConfig.prototype.setRestrictToOneIp = function(v) { this._restrictToOneIp = v; };
        ctx.GlobalAppConfig.prototype.getAllowedUserIds = function() { return this._allowedUserIds; };
        ctx.GlobalAppConfig.prototype.setAllowedUserIds = function(v) { this._allowedUserIds = v; };
        ctx.GlobalAppConfig.prototype.getBlockedUserIds = function() { return this._blockedUserIds; };
        ctx.GlobalAppConfig.prototype.setBlockedUserIds = function(v) { this._blockedUserIds = v; };
        ctx.GlobalAppConfig.prototype.getOpenRequestHandler = function() { return this._openRequestHandler; };
        ctx.GlobalAppConfig.prototype.setOpenRequestHandler = function(v) { this._openRequestHandler = v; };
        ctx.GlobalAppConfig.prototype.getSessionOpenedCallback = function() { return this._sessionOpenedCallback; };
        ctx.GlobalAppConfig.prototype.setSessionOpenedCallback = function(v) { this._sessionOpenedCallback = v; };
        ctx.GlobalAppConfig.prototype.getCategories = function() { return this._categories; };
        ctx.GlobalAppConfig.prototype.setCategories = function() { this._categories = Array.from(arguments); };
        ctx.GlobalAppConfig.prototype.getShowDeveloper = function() { return this._showDeveloper; };
        ctx.GlobalAppConfig.prototype.setShowDeveloper = function(v) { this._showDeveloper = v; };
        ctx.GlobalAppConfig.prototype.toString = function() { return JSON.stringify(this); };

        const externalServerAccess = self.externalServerAccess;

        // --- PaymentAccess ---
        const paymentAccess = {
            startKnuddelPurchase: function() { self._log('info', '[Payment] startKnuddelPurchase aufgerufen'); },
            requestKnuddelBuyBonusInfos: function(user, cb) { cb([]); },
            requestKnuddelBuyProducts: function(user, cb) { cb([]); },
            requestKnuddelShops: function(user, cb) { cb([]); },
            requestLoyaltyDetails: function(user, cb) { cb(null); },
            openKnuddelShop: function() { self._log('info', '[Payment] openKnuddelShop aufgerufen'); }
        };

        // --- KnuddelsServer ---
        ctx.KnuddelsServer = {
            execute: function(fileName) {
                self._executeFile(path.join(self.appDir, fileName));
            },
            listFiles: function(dir) {
                const fullPath = path.join(self.appDir, dir || '');
                try { return fs.readdirSync(fullPath); } catch (e) { return []; }
            },
            getDefaultBotUser: function() { return botUser; },
            getPersistence: function() { return appPersObj; },
            getChannel: function() { return channelObj; },
            getAppDeveloper: function() { return botUser; },
            getAppId: function() { return appInfo.getAppId(); },
            getAppName: function() { return appInfo.getAppName(); },
            getAppVersion: function() { return appInfo.getAppVersion(); },
            getUserAccess: function() { return userAccess; },
            getPaymentAccess: function() { return paymentAccess; },
            getExternalServerAccess: function() { return externalServerAccess; },
            registerInAppChatMessage: function() {},
            userExists: function(nick) { return Object.hasOwn(self.userIdMap, nick); },
            getUserId: function(nick) { return self._getUserId(nick); },
            canAccessUser: function(userId) { return true; },
            getNickCorrectCase: function(userId) { return userAccess.getNick(userId); },
            getUser: function(userId) { return userAccess.getUserById(userId); },
            refreshHooks: function() {
                // Re-read chatCommands from App
                if (self.appInstance && self.appInstance.chatCommands) {
                    self.chatCommands = self.appInstance.chatCommands;
                }
            },
            getDefaultLogger: function() { return loggerObj; },
            getFullImagePath: function(name) { return '/app/' + name; },
            getFullSystemImagePath: function(name) { return '/app/' + name; },
            isTestSystem: function() { return true; },
            isNewAppKnuddelTransferEnabled: function() { return true; },
            getChatServerInfo: function() {
                return {
                    isTestSystem: function() { return true; },
                    getServerId: function() { return 'emulator'; },
                    getRevision: function() { return 0; },
                    getVersion: function() { return 'Emulator 1.0'; }
                };
            },
            getAppServerInfo: function() {
                return {
                    getServerId: function() { return 'emulator'; },
                    getRevision: function() { return 0; },
                    getVersion: function() { return 'Emulator 1.0'; }
                };
            },
            getAppInfo: function() { return appInfo; },
            getAppAccess: function() { return appAccess; },
            getAppManagers: function() { return []; },
            createKnuddelPot: function(amount, params) {
                self._log('info', '[KnuddelPot] createKnuddelPot aufgerufen');
                return {
                    getId: () => 1, getState: () => ctx.KnuddelPotState.Open,
                    getKnuddelAmountPerParticipant: () => amount,
                    getKnuddelAmountTotal: () => amount,
                    getParticipants: () => [], getMaxFeeMultiplier: () => 1,
                    setFee: function() {}, getFeeUser: () => botUser,
                    getFeeMultiplier: () => 0, seal: function() {},
                    refund: function() {}, addWinner: function() {}, payout: function() {}
                };
            },
            getKnuddelPot: function() { return null; },
            getAllKnuddelPots: function() { return []; },
            getToplistAccess: function() { return toplistAccess; },
            getAppProfileEntryAccess: function() { return appProfileEntryAccess; },
            getPerformanceStats: function() { return []; }
        };

        // Console & utils
        ctx.console = console;
        ctx.setTimeout = setTimeout;
        ctx.setInterval = setInterval;
        ctx.clearTimeout = clearTimeout;
        ctx.clearInterval = clearInterval;
        // Standardkonstruktoren bleiben VM-eigen: Primitive und Prototypen teilen dieselbe Realm.

        return compatibilityRuntime.configureContext(this, ctx);
    }

    _executeFile(filePath) {
        if (!fs.existsSync(filePath)) {
            throw new Error('Datei nicht gefunden: ' + filePath);
        }
        const code = fs.readFileSync(filePath, 'utf-8');
        const filename = path.relative(this.appDir, filePath);
        try {
            const script = new vm.Script(code, { filename: filename });
            script.runInContext(this.vmContext);
        } catch (e) {
            this._log('error', `Fehler in ${filename}: ${e.message}\n${e.stack}`);
            throw e;
        }
    }

    // --- Public API ---

    start() {
        this._stopped = false;
        // The real Knuddels server runs Rhino 1.9.1, while this emulator uses
        // Node's VM. Warn before executing so Node-only syntax never goes
        // unnoticed, but deliberately keep the emulator runnable.
        this.rhinoWarnings = pruefeRhinoKompatibilitaet(this.appDir);
        this.rhinoWarnings.forEach((entry) => {
            this._log('warn', `[Rhino 1.9.1] ${entry.file}:${entry.line} – ${entry.hint}`);
        });
        const ctx = this._buildContext();

        // require() - executes a file relative to current app dir
        const self = this;
        ctx.require = function(fileName) {
            // Resolve relative to appDir
            let resolvedPath;
            if (fileName.startsWith('./') || fileName.startsWith('../')) {
                resolvedPath = path.resolve(self.appDir, fileName);
            } else {
                resolvedPath = path.resolve(self.appDir, fileName);
            }
            if (!resolvedPath.endsWith('.js')) resolvedPath += '.js';
            self._executeFile(resolvedPath);
        };
        ctx.KnuddelsServer.require = ctx.require;

        // Create VM context
        this.vmContext = vm.createContext(ctx);

        require('./stringExtensions').installStringExtensions(this);

        // Execute main.js
        this._log('info', 'Lade App: ' + this.appDir);
        this._executeFile(path.join(this.appDir, 'main.js'));

        // Get the App instance
        this.appInstance = vm.runInContext('typeof App !== "undefined" ? App : null', this.vmContext);

        if (!this.appInstance) {
            throw new Error('Kein App-Objekt gefunden! main.js muss "var App = ..." definieren.');
        }

        // Read chatCommands
        if (this.appInstance.chatCommands) {
            this.chatCommands = this.appInstance.chatCommands;
        }

        // Call onAppStart
        if (typeof this.appInstance.onAppStart === 'function') {
            try {
                this.appInstance.onAppStart();
            } catch (e) {
                this._log('error', 'Fehler in onAppStart: ' + e.message + '\n' + e.stack);
                throw e;
            }
        }
    }

    shutdown() {
        if (this._stopped) return;
        compatibilityRuntime.shutdown(this);
        if (this.appInstance) {
            if (typeof this.appInstance.onPrepareShutdown === 'function') {
                try { this.appInstance.onPrepareShutdown(3); } catch (e) { this._log('error', 'Fehler in onPrepareShutdown: ' + e.message); }
            }
            if (typeof this.appInstance.onShutdown === 'function') {
                try { this.appInstance.onShutdown(); } catch (e) { this._log('error', 'Fehler in onShutdown: ' + e.message); }
            }
        }
    }

    restart() {
        const users = Array.from(this.onlineUsers.values()).filter(user => user.isOnlineInChannel());
        this._restarting = true;
        try {
            this.shutdown(); this.toplists = {}; this.chatCommands = {}; this.appInstance = null; this.startupError = null;
            this.cluster.instances.get(this.options.instanceId).cacheVersion++;
            this.start();
            users.forEach(user => {
                if (this.appInstance && this.appInstance.onUserJoined && !user.isLocked()) {
                    try { this.appInstance.onUserJoined(user); } catch (error) { this._log('error', 'Fehler beim Wiederbeitritt: ' + error.message); }
                }
            });
            if (this.eventHandler && this.eventHandler.onAppRestarted) this.eventHandler.onAppRestarted();
        } catch (error) { this.startupError = error.message; this.shutdown(); throw error; }
        finally { this._restarting = false; }
    }

    userJoin(nick, gender, age, roles, clientType, isAgeVerified) {
        if (this._stopped) return false;
        if (typeof nick !== 'string' || !nick.trim()) throw new TypeError('Nickname darf nicht leer sein.');
        const validClientTypes = ['Applet', 'Browser', 'Android', 'IOS', 'Offline', 'Web', 'MobileWeb'];
        const normalizedClientType = validClientTypes.indexOf(clientType) >= 0 ? clientType : 'Browser';
        const normalizedRoles = this._normalizeRoles(roles);

        // Reuse existing user object if available (mirrors real platform behavior
        // where user objects are persistent and referenced by game state)
        let user = this.onlineUsers.get(nick);
        const knownId = this.userIdMap[nick];
        if (knownId && (this.virtualServices.state.profiles[knownId] || {}).locked) {
            this._log('warn', nick + ' ist im Testszenario gesperrt.'); return false;
        }
        if (user) {
            user._isOnline = true;
            user._isAppManager = normalizedRoles.isAppManager;
            user._isChannelModerator = normalizedRoles.isChannelModerator;
            user._clientType = normalizedClientType;
            user._isAgeVerified = !!isAgeVerified;
            user._age = age === undefined ? user._age : age;
            user._gender = gender || user._gender;
        } else {
            const userId = this._getUserId(nick);
            user = this._createUser(nick, userId, gender || 'Male', age || 25, true, false, normalizedRoles, normalizedClientType, isAgeVerified);
            this.onlineUsers.set(nick, user);
        }

        if (this.appInstance && typeof this.appInstance.onUserJoined === 'function') {
            try {
                this.appInstance.onUserJoined(user);
            } catch (e) {
                this._log('error', `Fehler in onUserJoined(${nick}): ${e.message}\n${e.stack}`);
            }
        }
        return user;
    }

    userLeave(nick) {
        const user = this.onlineUsers.get(nick);
        if (!user || !user._isOnline) return;

        // Close all sessions for this user
        const sessionsToClose = [...user._sessions];
        sessionsToClose.forEach(s => {
            try { s.remove(); } catch (e) {}
        });

        // Keep user object in map (mirrors real platform where user objects persist),
        // but mark as offline. This ensures game state references remain valid.
        user._isOnline = false;
        this.nicklistIcons.delete(nick);

        if (!this._stopped && this.appInstance && typeof this.appInstance.onUserLeft === 'function') {
            try {
                this.appInstance.onUserLeft(user);
            } catch (e) {
                this._log('error', `Fehler in onUserLeft(${nick}): ${e.message}\n${e.stack}`);
            }
        }
    }

    handlePublicMessage(nick, message) {
        const user = this.onlineUsers.get(nick);
        if (!this.userScenarios.canTalk(user)) return false;

        // Create message object
        const msgObj = {
            getAuthor: function() { return user; },
            getText: function() { return message; },
            getRawText: function() { return message; },
            getCreationDate: function() { return new Date(); }
        };

        // Call mayShowPublicMessage first (if defined by the app)
        let mayShow = true;
        if (this.appInstance && typeof this.appInstance.mayShowPublicMessage === 'function') {
            try {
                mayShow = this.appInstance.mayShowPublicMessage(msgObj) !== false;
            } catch (e) {
                this._log('error', `Fehler in mayShowPublicMessage: ${e.message}`);
            }
        }

        // Call onPublicMessage (if defined by the app) only when message is shown
        if (mayShow && this.appInstance && typeof this.appInstance.onPublicMessage === 'function') {
            try {
                this.appInstance.onPublicMessage(msgObj);
            } catch (e) {
                this._log('error', `Fehler in onPublicMessage: ${e.message}`);
            }
        }

        if (mayShow) this.userScenarios.consumeTalk(user);
        return mayShow;
    }

    handlePublicActionMessage(nick, message) {
        const user = this.onlineUsers.get(nick);
        if (!this.userScenarios.canTalk(user)) return false;

        // Create action message object
        const msgObj = {
            getAuthor: function() { return user; },
            getText: function() { return message; },
            getRawText: function() { return message; },
            getCreationDate: function() { return new Date(); },
            getFunctionName: function() { return ''; }
        };

        // Call mayShowPublicActionMessage first (if defined by the app)
        let mayShow = true;
        if (this.appInstance && typeof this.appInstance.mayShowPublicActionMessage === 'function') {
            try {
                mayShow = this.appInstance.mayShowPublicActionMessage(msgObj) !== false;
            } catch (e) {
                this._log('error', `Fehler in mayShowPublicActionMessage: ${e.message}`);
            }
        }

        // Call onPublicActionMessage (if defined by the app) only when message is shown
        if (mayShow && this.appInstance && typeof this.appInstance.onPublicActionMessage === 'function') {
            try {
                this.appInstance.onPublicActionMessage(msgObj);
            } catch (e) {
                this._log('error', `Fehler in onPublicActionMessage: ${e.message}`);
            }
        }

        if (mayShow) this.userScenarios.consumeTalk(user);
        return mayShow;
    }

    handlePrivateMessage(nick, message) { return this.userScenarios.receive(nick, message, 'Private'); }
    handlePublicEventMessage(nick, message) { return this.userScenarios.receive(nick, message, 'PublicEvent'); }

    handleChatCommand(nick, command, params) {
        if (this._stopped) return;
        command = String(command).toLowerCase();
        const user = this.onlineUsers.get(nick);
        if (!user || user.isLocked() || (!user.isOnlineInChannel() && !user._sessions.some(session => session._viewModeName === 'Global'))) return;
        try {
            if (command === 'dice' || command === 'diceo') return user.triggerDice(this.vmContext.DiceConfigurationFactory.fromString('/' + command + ' ' + params));
            if (command === 'p') return this.handlePrivateMessage(nick, String(params || '').replace(/^[^:]*:\s*/, ''));
            if (command === 'me') return this.handlePublicActionMessage(nick, params);
            if (command === 'fav' || command === 'unfav') return this.setGlobalFavorite(user, String(params).trim(), command === 'fav');
        } catch (error) { this._log('error', error.message); return; }

        // Try to refresh commands
        if (this.appInstance && this.appInstance.chatCommands) {
            this.chatCommands = this.appInstance.chatCommands;
        }

        const handler = this.chatCommands[command];
        if (handler) {
            try {
                handler(user, params || '', command);
            } catch (e) {
                this._log('error', `Fehler in Command /${command}: ${e.message}\n${e.stack}`);
            }
        } else {
            this._log('warn', `Unbekannter Command: /${command}`);
        }
    }

    handleClientEvent(nick, sessionId, eventType, eventData) {
        const user = this.onlineUsers.get(nick);
        if (!user) return;

        const session = this.sessions.get(sessionId);
        if (!session || session.getUser() !== user || session._closed) {
            this.compatibility.notice('invalid-session', 'Event verworfen: geschlossene, fremde oder unbekannte AppContentSession.');
            return;
        }
        let payload;
        try { payload = validateEvent(eventType, eventData); }
        catch (error) { this._log('error', error.message); return; }

        if (this.appInstance && typeof this.appInstance.onEventReceived === 'function') {
            try {
                this.appInstance.onEventReceived(user, eventType, payload, session);
            } catch (e) {
                this._log('error', `Fehler in onEventReceived(${eventType}): ${e.message}\n${e.stack}`);
            }
        }
    }

    handleAppContentClosed(nick, sessionId) {
        const session = this.sessions.get(sessionId);
        if (session && session.getUser().getNick() === nick) {
            session.remove();
        }
    }

    getOnlineUserNicks() {
        return Array.from(this.onlineUsers).filter(([, user]) => user.isOnlineInChannel()).map(([nick]) => nick);
    }

    // --- GlobalApps (Emulator-Menü "Apps und Spiele") ---
    // Liste der registrierten GlobalApps mit Anzeigename und Bildpfad.
    getRegisteredGlobalApps(nick) {
        const list = [];
        const insts = this._globalAppInstances || {};
        Object.keys(insts).forEach((id) => {
            const inst = insts[id];
            const cfg = inst.getAppConfig ? inst.getAppConfig() : inst._config;
            let name = id, image = '';
            try { if (cfg && cfg.getDisplayName) name = cfg.getDisplayName() || id; } catch (e) {}
            try { if (cfg && cfg.getImagePath) image = cfg.getImagePath() || ''; } catch (e) {}
            const user = this.onlineUsers.get(nick);
            list.push({ id: id, name: name, image: image, favorite: !!user && inst.hasAsFavorite(user) });
        });
        return list;
    }

    // Öffnet eine GlobalApp für den User (wie der Klick im Chat-Menü). Rendert
    // die Lobby bzw. das Spielfenster über den openRequestHandler.
    openGlobalAppForUser(nick, appId) {
        const user = this.onlineUsers.get(nick);
        if (!user) return false;
        const inst = (this._globalAppInstances || {})[appId];
        if (!inst) return false;
        try {
            return !!inst.openGlobalApp(user, true);
        } catch (e) {
            if (this.eventHandler) this.eventHandler.onLog('error', 'openGlobalApp(' + appId + '): ' + e.message);
            return false;
        }
    }

    getOnlineUsersWithIcons() {
        const result = [];
        for (const nick of this.getOnlineUserNicks()) {
            const user = this.onlineUsers.get(nick);
            result.push({
                nick: nick,
                clientType: user && user._clientType ? user._clientType : 'Browser',
                icons: this.nicklistIcons.get(nick) || []
            });
        }
        return result;
    }

    _addNicklistIcon(nick, imagePath, imageWidth) {
        if (!this.nicklistIcons.has(nick)) {
            this.nicklistIcons.set(nick, []);
        }
        const icons = this.nicklistIcons.get(nick);
        // Avoid duplicate icons with same path
        for (let i = 0; i < icons.length; i++) {
            if (icons[i].imagePath === imagePath) return;
        }
        icons.push({ imagePath: imagePath, imageWidth: imageWidth || 16 });
        this._log('debug', `[NicklistIcon] +Icon für ${nick}: ${imagePath}`);
        if (this.eventHandler && this.eventHandler.onNicklistIconUpdate) {
            this.eventHandler.onNicklistIconUpdate(nick, icons.slice());
        }
    }

    _removeNicklistIcon(nick, imagePath) {
        if (!this.nicklistIcons.has(nick)) return;
        const icons = this.nicklistIcons.get(nick);
        const filtered = icons.filter(ic => ic.imagePath !== imagePath);
        this.nicklistIcons.set(nick, filtered);
        this._log('debug', `[NicklistIcon] -Icon für ${nick}: ${imagePath}`);
        if (this.eventHandler && this.eventHandler.onNicklistIconUpdate) {
            this.eventHandler.onNicklistIconUpdate(nick, filtered.slice());
        }
    }

    getRegisteredCommands() {
        if (this.appInstance && this.appInstance.chatCommands) {
            this.chatCommands = this.appInstance.chatCommands;
        }
        return Object.keys(this.chatCommands);
    }

    getRhinoWarnings() {
        return this.rhinoWarnings.slice();
    }

    getCompatibilityReport() {
        const users = Array.from(this.onlineUsers.values());
        if (this.vmContext) users.unshift(this.vmContext.KnuddelsServer.getDefaultBotUser());
        return this.compatibility.snapshot({ appName: this.appConfig.appName, users: this.virtualServices.snapshot(users),
            accessibleDomains: this.externalServerAccess.domains, rhinoWarnings: this.rhinoWarnings,
            runtimeErrors: this.runtimeErrors, startupError: this.startupError || null, running: !this._stopped,
            settings: { ...this.virtualServices.state.settings, shops: this.virtualServices.state.shops },
            channel: this.virtualServices.state.channel, instances: this.cluster.snapshot(), instanceId: this.options.instanceId,
            pendingPurchases: this.virtualServices.state.purchases, products: this.localPayments.products() });
    }

    deleteTestUser(nick) { compatibilityRuntime.deleteUser(this, nick); }

    // --- Toplist Queries (Emulator) ---

    /**
     * Returns all registered toplists as [{key, displayName, ascending}]
     */
    getAvailableToplists() {
        const result = [];
        for (const key in this.toplists) {
            if (!Object.hasOwn(this.toplists, key)) continue;
            const tl = this.toplists[key];
            result.push({
                key: tl._key,
                displayName: tl._displayName || tl._key,
                ascending: !!tl._ascending
            });
        }
        return result.sort((a, b) => this.toplists[a.key]._sortIndex - this.toplists[b.key]._sortIndex);
    }

    getToplistRankings(key) {
        const tl = Object.hasOwn(this.toplists, key) ? this.toplists[key] : null;
        if (!tl) return null;
        const ascending = !!tl._ascending;
        const displayName = tl._displayName || key;
        const persistenceKey = tl.getUserPersistenceNumberKey();
        const entries = this.persistenceQueries.sorted(persistenceKey, { ascending }).map(entry => ({
            nick: entry.getUser().getNick(), value: entry.getValue(), rank: entry.getRank(), position: entry.getPosition()
        }));
        return { displayName, ascending, entries };
    }
}

module.exports = { AppRunner };
