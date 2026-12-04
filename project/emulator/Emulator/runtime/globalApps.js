function configureGlobalApps(runner, context) {
    const access = context.KnuddelsServer.getAppAccess();
    const register = access.registerGlobalApp;
    const state = runner.virtualServices.state;
    state.favorites = state.favorites || {};
    access.registerGlobalApp = config => {
        const id = config.getId();
        if (typeof id !== 'string' || !/^[a-zA-Z0-9]{1,25}$/.test(id)) throw new TypeError('GlobalApp-ID: 1–25 Buchstaben oder Ziffern.');
        if (access.getGlobalAppInstance(id)) throw new Error('Diese globale App ist bereits registriert. Verwende setAppConfig.');
        const instance = register(config);
        instance.hasAsFavorite = user => (state.favorites[user.getUserId()] || []).includes(id);
        instance.getActiveSessions = () => Array.from(runner.sessions.values()).filter(session => session._globalAppInstance === instance);
        instance.getActiveSession = user => instance.getActiveSessions().find(session => session.getUser().getUserId() === (typeof user === 'number' ? user : user.getUserId())) || null;
        instance.closeActiveSessions = () => instance.getActiveSessions().forEach(session => session.remove());
        instance.setAppConfig = next => {
            if (!next || next.getId() !== id) throw new Error('Die GlobalApp-ID darf beim Aktualisieren nicht geändert werden.');
            instance._config = next;
        };
        instance.openGlobalApp = (user, forceReplace = false) => {
            const current = instance.getAppConfig();
            const existing = instance.getActiveSession(user);
            if (existing && !forceReplace) return existing;
            if ((!user.isOnlineInChannel() && !user._sessions.some(session => session._viewModeName === 'Global')) || user.isLocked()) return undefined;
            const status = user.getUserStatus();
            if (user.getAge() < current._minAge || user.getAge() > current._maxAge ||
                (Date.now() - user.getRegDate().getTime()) / 86400000 < current._minRegDays ||
                (current._minStatus && status.getNumericStatus() < current._minStatus.getNumericStatus()) ||
                (current._allowedGenders.length && !current._allowedGenders.some(gender => String(gender) === String(user.getGender()))) ||
                (current._allowedUserIds.length && !current._allowedUserIds.includes(user.getUserId())) ||
                current._blockedUserIds.includes(user.getUserId()) || !runner.compatibility.canShow(user, context.AppViewMode.Global)) return undefined;
            if (current.isRestrictToOneIp() && instance.getActiveSessions().some(session => session.getUser() !== user &&
                runner.userScenarios.profile(session.getUser()).ip === runner.userScenarios.profile(user).ip)) {
                user.sendPrivateMessage('Diese globale App ist im Testszenario bereits für dieselbe IP-Adresse geöffnet.'); return undefined;
            }
            const handler = current.getOpenRequestHandler();
            if (typeof handler !== 'function') throw new TypeError('Die globale App benötigt einen OpenRequestHandler.');
            const content = handler(user, instance);
            if (!content) return undefined;
            if (content._viewMode !== context.AppViewMode.Global) throw new TypeError('Globale Apps benötigen AppViewMode.Global.');
            // Eine globale Ansicht pro UserApp; der neue Inhalt wird vor dem Schließen geprüft.
            runner.contentSessions.validate(content);
            user._sessions.filter(session => session._viewModeName === 'Global').forEach(session => session.remove());
            const session = runner._sendAppContent(user, content);
            if (!session) return undefined;
            session._globalAppInstance = instance;
            const callback = current.getSessionOpenedCallback();
            if (callback) {
                try { callback(session); } catch (error) { runner._log('error', 'Fehler im SessionOpenedCallback: ' + error.message); }
            }
            return session;
        };
        return instance;
    };
    const unregister = access.unregisterGlobalApp;
    access.unregisterGlobalApp = id => { const instance = access.getGlobalAppInstance(id); if (instance) instance.closeActiveSessions(); return unregister(id); };
    runner.setGlobalFavorite = (user, id, enabled) => {
        if (!access.getGlobalAppInstance(id)) throw new Error('Globale App wurde nicht gefunden.');
        const favorites = new Set(state.favorites[user.getUserId()] || []);
        if (enabled) favorites.add(id); else favorites.delete(id);
        state.favorites[user.getUserId()] = Array.from(favorites); runner.virtualServices.save();
    };
}

module.exports = { configureGlobalApps };
