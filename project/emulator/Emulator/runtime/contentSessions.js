const { jsonCopy, eventData, dimension } = require('./compatibilityPolicy');

class ContentSessions {
    constructor(runner) { this.runner = runner; }

    create(context, htmlFile, mode, width, height) {
        const runner = this.runner;
        const content = new context.AppContent();
        content._htmlFile = htmlFile;
        content._viewMode = context.AppViewMode[mode];
        const minimum = mode === 'Overlay' || mode === 'Headerbar' ? 20 : 50;
        const defaultWidth = mode === 'Overlay' ? 200 : 300;
        const defaultHeight = mode === 'Overlay' ? 350 : (mode === 'Headerbar' ? 50 : 400);
        content._width = mode === 'Headerbar' ? -1 : dimension(width === undefined ? defaultWidth : width, minimum, 1000, 'Breite');
        content._height = dimension(height === undefined ? defaultHeight : height, minimum, mode === 'Headerbar' ? 500 : 1000, 'Höhe');
        content._loadConfig = new context.LoadConfiguration();
        content._responsive = false;
        content._allowJFX = true;
        content._closeListeners = [];
        content.getSessions = () => Array.from(runner.sessions.values()).filter(s => s._appContent === content);
        content.getUsers = () => Array.from(new Set(content.getSessions().map(s => s.getUser())));
        content.sendEvent = (type, data) => {
            const payload = eventData(type, data);
            content.getSessions().forEach(s => s.sendEvent(type, payload));
        };
        content.addCloseListener = callback => {
            if (typeof callback !== 'function') throw new TypeError('Close-Listener muss eine Funktion sein.');
            content._closeListeners.push(callback);
        };
        content.remove = () => content.getSessions().forEach(s => s.remove());
        content.replaceWithAppContent = next => {
            this.validate(next);
            content.getSessions().forEach(s => this.replace(s, next));
        };
        content.setResponsive = value => {
            content._responsive = !!value;
            content.getSessions().forEach(s => this.emit(s, 'onAppContentSettings'));
        };
        content.isResponsive = () => content._responsive;
        content.setAllowJFXBrowser = value => { content._allowJFX = !!value; };
        content.isAllowJFXBrowser = () => content._allowJFX;
        return content;
    }

    validate(content) {
        if (!content || typeof content.getSessions !== 'function' || !content._htmlFile) throw new TypeError('Ein AppContent mit HTMLFile ist erforderlich.');
        jsonCopy(content._htmlFile._pageData, 'pageData');
    }

    emit(session, method) {
        const handler = this.runner.eventHandler;
        const content = session._appContent;
        if (handler && typeof handler[method] === 'function') handler[method](session._user.getNick(), session._sessionId,
            content._htmlFile._assetPath, jsonCopy(content._htmlFile._pageData, 'pageData'), content._viewMode._name,
            content._width, content._height, content._responsive, {
                enabled: content._loadConfig._Enabled !== false,
                text: content._loadConfig._Text === undefined ? 'Lädt…' : content._loadConfig._Text,
                background: content._loadConfig._BackgroundColor || '#ffffff', foreground: content._loadConfig._ForegroundColor || '#000000',
                backgroundImage: content._loadConfig._BackgroundImage || '', indicatorImage: content._loadConfig._LoadingIndicatorImage || ''
            });
    }

    notifyClose(user, content, replacing) {
        content._closeListeners.slice().forEach(callback => {
            try { callback(user, content, replacing); }
            catch (error) { this.runner._log('error', 'Fehler im Close-Listener: ' + error.message); }
        });
    }

    send(user, content) {
        this.validate(content);
        if (this.runner._stopped) throw new Error('Die App wurde heruntergefahren.');
        if (user._sendingContent || !this.runner.compatibility.canShow(user, content._viewMode)) return null;
        const runner = this.runner;
        const id = 'session_' + (++runner.sessionCounter);
        const session = {
            _sessionId: id, _user: user, _appContent: content, _viewModeName: content._viewMode._name,
            _openTimestamp: new Date(), _closed: false,
            getUser: () => user, getAppContent: () => session._appContent,
            getAppViewMode: () => session._appContent._viewMode,
            getGlobalAppInstance: () => session._globalAppInstance || null,
            getOpenTimestamp: () => session._openTimestamp,
            isConnectedUsingDirectConnection: () => false,
            sendEvent: (type, data) => {
                const payload = eventData(type, data);
                if (session._closed) throw new Error('Die AppContentSession ist bereits geschlossen.');
                if (runner.eventHandler && runner.eventHandler.onSessionEvent) runner.eventHandler.onSessionEvent(user.getNick(), id, type, payload);
            },
            remove: () => {
                if (session._closed) return;
                session._closed = true;
                user._sessions.splice(user._sessions.indexOf(session), 1);
                runner.sessions.delete(id);
                this.notifyClose(user, session._appContent, false);
                if (runner.eventHandler && runner.eventHandler.onAppContentRemove) runner.eventHandler.onAppContentRemove(user.getNick(), id);
            }
        };
        user._sessions.push(session);
        runner.sessions.set(id, session);
        user._sendingContent = true;
        try { this.emit(session, 'onAppContentShow'); }
        finally { user._sendingContent = false; }
        return session;
    }

    replace(session, next) {
        this.validate(next);
        const user = session._user;
        if (user._sendingContent || session._closed || !this.runner.compatibility.canShow(user, next._viewMode)) return false;
        const previous = session._appContent;
        user._sendingContent = true;
        try {
            session._appContent = next;
            session._viewModeName = next._viewMode._name;
            this.notifyClose(user, previous, true);
            this.emit(session, 'onAppContentReplace');
        } finally { user._sendingContent = false; }
        return true;
    }
}

module.exports = { ContentSessions };
