/**
 * Knuddels Client API for Emulator
 * This file is injected into app iframes BEFORE any app scripts execute.
 * Configuration is read from window.__EMULATOR_CONFIG.
 */
(function() {
    var config = window.__EMULATOR_CONFIG || {};

    window.Client = window.Client || {};
    Client.pageData = config.pageData || {};
    Client._sessionId = config.sessionId || '';
    Client._eventListeners = {};
    // A UserApp can receive its initial state while external scripts from the
    // HTML page are still loading. Keep it until the matching listener has
    // been registered, just as the Knuddels web client does.
    Client._pendingEvents = {};
    Client._nick = config.nick || '';
    Client._clientType = config.clientType || 'Browser';
    Client._emulatorProfile = config.capabilityProfile || 'desktop';

    // Capability profiles are installed before any UserApp script runs. They
    // deliberately alter actual context creation instead of spoofing feature
    // detection, so an app's fallback paths receive the same null/undefined
    // values they would get from a restricted client.
    (function applyCapabilityProfile(profile) {
        var disableWebGL = profile === 'no-webgl';
        var disableWebGL2 = disableWebGL || profile === 'webgl1-only';
        if (disableWebGL || disableWebGL2) {
            var originalGetContext = HTMLCanvasElement.prototype.getContext;
            HTMLCanvasElement.prototype.getContext = function(contextType) {
                if ((disableWebGL && (contextType === 'webgl' || contextType === 'experimental-webgl')) ||
                    (disableWebGL2 && contextType === 'webgl2')) return null;
                return originalGetContext.apply(this, arguments);
            };
        }
        if (profile === 'no-wasm') {
            try { Object.defineProperty(window, 'WebAssembly', { configurable: true, value: undefined }); } catch (e) {}
        }

        // Knuddels frames are not browser tabs. Keep the permitted frame APIs
        // close to that environment and make modal calls non-blocking.
        window.alert = function() { console.log.apply(console, ['[App alert]'].concat([].slice.call(arguments))); };
        window.prompt = function() { return null; };
        window.confirm = function() { return false; };
        ['back', 'forward', 'go', 'pushState', 'replaceState'].forEach(function(method) {
            try { window.history[method] = function() {}; } catch (e) {}
        });
    })(Client._emulatorProfile);

    // The platform enum deliberately uses IOS (not iOS), matching the
    // Knuddels server API.
    window.ClientType = {
        Applet: { toString: function() { return 'Applet'; } },
        Browser: { toString: function() { return 'Browser'; } },
        Android: { toString: function() { return 'Android'; } },
        IOS: { toString: function() { return 'IOS'; } },
        Offline: { toString: function() { return 'Offline'; } },
        Web: { toString: function() { return 'Web'; } },
        MobileWeb: { toString: function() { return 'MobileWeb'; } }
    };
    if (!window.ClientType[Client._clientType]) Client._clientType = 'Browser';

    // Browser engines do not normally allow their user agent to be changed at
    // runtime.  These safe per-iframe overrides cover the common feature
    // detection used by UserApps; they do not claim to be a native emulator.
    var mobileProfiles = {
        Android: {
            userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
            platform: 'Linux armv8l', vendor: 'Google Inc.', maxTouchPoints: 5,
            browserType: 'Chrome', browserVersion: '120'
        },
        IOS: {
            userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
            platform: 'iPhone', vendor: 'Apple Computer, Inc.', maxTouchPoints: 5,
            browserType: 'Safari', browserVersion: '17'
        }
    };
    var mobileProfile = mobileProfiles[Client._clientType];
    if (mobileProfile) {
        ['userAgent', 'platform', 'vendor', 'maxTouchPoints'].forEach(function(property) {
            try {
                Object.defineProperty(window.navigator, property, {
                    configurable: true,
                    get: function() { return mobileProfile[property]; }
                });
            } catch (e) { /* Property is read-only in this browser. */ }
        });
    }

    Client.sendEvent = function(type, data) {
        data = window.EmulatorCompatibility.eventData(type, data);
        window.parent.postMessage({
            source: 'knuddels-app',
            type: 'clientEvent',
            sessionId: Client._sessionId,
            eventType: type,
            eventData: data
        }, '*');
    };

    Client.addEventListener = function(type, callback) {
        if (!Client._eventListeners[type]) Client._eventListeners[type] = [];
        Client._eventListeners[type].push(callback);

        var pending = Client._pendingEvents[type];
        if (pending && pending.length) {
            delete Client._pendingEvents[type];
            pending.forEach(function(event) { Client.dispatchEvent(event); });
        }
    };

    Client.removeEventListener = function(type, callback) {
        if (!Client._eventListeners[type]) return;
        if (callback) {
            Client._eventListeners[type] = Client._eventListeners[type].filter(function(cb) { return cb !== callback; });
        } else {
            delete Client._eventListeners[type];
        }
    };

    Client.dispatchEvent = function(event) {
        var type = event.type || event._type;
        var listeners = Client._eventListeners[type] || [];
        listeners.forEach(function(cb) {
            try { cb(event); } catch(e) { console.error('Event handler error:', e); }
        });
    };

    Client._receiveEvent = function(type, data) {
        var event = { type: type, _type: type, data: data, _data: data };
        if (!Client._eventListeners[type] || Client._eventListeners[type].length === 0) {
            var pending = Client._pendingEvents[type] || (Client._pendingEvents[type] = []);
            pending.push(event);
            return;
        }
        Client.dispatchEvent(event);
    };

    Client.close = function() {
        window.parent.postMessage({
            source: 'knuddels-app',
            type: 'closeSession',
            sessionId: Client._sessionId
        }, '*');
    };

    Client.executeSlashCommand = function(command) {
        window.parent.postMessage({
            source: 'knuddels-app',
            type: 'slashCommand',
            sessionId: Client._sessionId,
            command: command
        }, '*');
    };

    Client.getNick = function() { return Client._nick; };
    Client.getClientType = function() { return window.ClientType[Client._clientType]; };
    Client.isK3Client = function() { return true; };
    Client.getCacheInvalidationId = function() { return config.cacheInvalidationId || 'emulator_' + (config.instanceId || 'root') + '_1'; };
    Client.getDirectConnection = function() { return Promise.resolve(null); };
    Client.addConnectionTypeChangeListener = function() {};
    Client.removeConnectionTypeChangeListener = function() {};
    Client.getHostFrame = function() { return Client._hostFrame; };

    // Pfade werden – wie beim echten Knuddels-Client – relativ zum aktuellen
    // Dokument aufgelöst (der Emulator injiziert dazu ein <base href="/app/<dir>/">).
    // Also z. B. includeJS('../rules/rules.js') vom Spiel-HTML aus.
    Client.includeJS = function() {
        var args = Array.prototype.slice.call(arguments);
        args.forEach(function(file) {
            var script = document.createElement('script');
            var url = new URL(file, document.baseURI); url.searchParams.set('_emulator_cache', Client.getCacheInvalidationId());
            script.src = url.href;
            document.head.appendChild(script);
        });
    };

    Client.includeCSS = function() {
        var args = Array.prototype.slice.call(arguments);
        args.forEach(function(file) {
            var link = document.createElement('link');
            link.rel = 'stylesheet';
            var url = new URL(file, document.baseURI); url.searchParams.set('_emulator_cache', Client.getCacheInvalidationId());
            link.href = url.href;
            document.head.appendChild(link);
        });
    };

    // Sound playback
    Client._soundCache = {};
    Client.playSound = function(fileName) {
        if (!fileName) return;
        try {
            // Resolve relative path against <base> tag or current location
            var audio = Client._soundCache[fileName];
            if (!audio) {
                audio = new Audio(fileName);
                Client._soundCache[fileName] = audio;
            } else {
                // Reset to start if already playing
                audio.currentTime = 0;
            }
            audio.play().catch(function(e) {
                console.warn('[Emulator] Sound konnte nicht abgespielt werden:', fileName, e.message);
            });
        } catch (e) {
            console.warn('[Emulator] Sound-Fehler:', fileName, e);
        }
    };
    Client.prefetchSound = function(fileName) {
        if (!fileName) return;
        try {
            if (!Client._soundCache[fileName]) {
                Client._soundCache[fileName] = new Audio(fileName);
            }
        } catch (e) { /* ignore */ }
    };
    Client.freeSound = function(fileName) {
        if (fileName && Client._soundCache[fileName]) {
            delete Client._soundCache[fileName];
        }
    };

    function hostFrameSettings(settings) {
        window.parent.postMessage({ source: 'knuddels-app', type: 'hostFrameSettings', sessionId: Client._sessionId, settings: settings }, '*');
    }

    // Client.HostFrame
    Client._hostFrame = {
        setTitle: function(title) { hostFrameSettings({ title: String(title) }); },
        setBackgroundColor: function(color) { hostFrameSettings({ background: String(color) }); },
        setIcons: function() {
            if (config.clientType !== 'Applet' || config.viewMode !== 'Popup') return;
            hostFrameSettings({ icons: Array.from(arguments).map(value => new URL(String(value), document.baseURI).href) });
        },
        setResizable: function(value) {
            if (config.clientType === 'Applet' && config.viewMode === 'Popup') hostFrameSettings({ resizable: !!value });
        },
        focus: function() { hostFrameSettings({ focus: true }); },
        setSize: function(width, height) {
            window.parent.postMessage({
                source: 'knuddels-app',
                type: 'hostFrameSetSize',
                sessionId: Client._sessionId,
                width: width,
                height: height
            }, '*');
        },
        setMinSize: function(width, height) { hostFrameSettings({ minWidth: width, minHeight: height }); },
        setMaxSize: function(width, height) { hostFrameSettings({ maxWidth: width, maxHeight: height }); },
        getAppViewMode: function() { return config.viewMode || 'Overlay'; },
        getBrowserType: function() { return mobileProfile ? mobileProfile.browserType : 'Chrome'; },
        getBrowserVersion: function() { return mobileProfile ? mobileProfile.browserVersion : '100'; }
    };
    // Alias so toolbar.html can call Client.HostFrame.setSize() directly
    Client.HostFrame = Client._hostFrame;

    // Client.Color
    Client.Color = function() {};
    Client.Color.fromRGB = function(r, g, b) {
        return {
            _r: r, _g: g, _b: b,
            getRed: function() { return r; },
            getGreen: function() { return g; },
            getBlue: function() { return b; },
            asHexString: function() {
                return '#' + ('0' + r.toString(16)).slice(-2) + ('0' + g.toString(16)).slice(-2) + ('0' + b.toString(16)).slice(-2);
            }
        };
    };
    Client.Color.fromHexString = function(s) {
        s = s.replace('#', '');
        return Client.Color.fromRGB(parseInt(s.substr(0, 2), 16), parseInt(s.substr(2, 2), 16), parseInt(s.substr(4, 2), 16));
    };

    // Client.Event
    Client.Event = function(type, data) {
        this.type = type;
        this._type = type;
        this.data = data;
        this._data = data;
    };

    console.log('[Emulator] Client API injected, pageData:', Client.pageData);
})();
