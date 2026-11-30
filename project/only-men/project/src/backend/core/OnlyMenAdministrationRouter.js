// Prüft Rechte und Herkunft jeder Verwaltungsaktion vor dem Aufruf ihres Fachmoduls.
OM.core.createAdministrationRouter = function(panel, reports, words, status, appUpdate, partners, announcements, texts, newsletter) {
    var actions = {
        refreshAdministrationReports: reports.refresh, completeAdministrationReport: reports.complete,
        refreshBlockedWords: function(user, data, session) { words.refresh(user, session); },
        addBlockedWord: function(user, data, session) { words.add(user, data.word, session); },
        removeBlockedWord: function(user, data, session) { words.remove(user, data.word, session); },
        refreshAdministrationStatus: function(user, data, session) { status.send(user, session); },
        requestAdministrationUpdate: function(user, data, session) { appUpdate.request(user, session); },
        refreshPartnerAdvertising: partners.refresh, savePartnerAdvertisingSettings: partners.saveSettings,
        savePartnerAdvertising: partners.savePartner, sendPartnerAdvertising: partners.sendNow,
        refreshBotAnnouncements: announcements.refresh, saveBotAnnouncementSettings: announcements.saveSettings,
        saveBotAnnouncement: announcements.saveTemplate, sendBotAnnouncement: announcements.sendNow,
        refreshBotTexts: texts.refresh, saveBotText: texts.save, saveGreetingSettings: texts.saveGreetingSettings,
        refreshNewsletterAdministration: newsletter.refresh, saveNewsletterDraft: newsletter.save, sendNewsletter: newsletter.send
    };
    return function(user, type, data, session) {
        var requestId, responseSession;
        if (!Object.prototype.hasOwnProperty.call(actions, type)) { return false; }
        requestId = typeof data.requestId === 'string' && /^[a-zA-Z0-9-]{1,64}$/.test(data.requestId) ? data.requestId : '';
        if (!OM.util.mayManageApp(user) || !panel.ownsSession(user, session)) {
            if (session) { session.sendEvent('administrationDenied', { requestId: requestId, message: 'Kein Zugriff. Öffne die Verwaltung erneut mit /om. Sie ist nur für AppManager und Channelinhaber verfügbar.' }); if (requestId) { session.sendEvent('administrationRequestCompleted', { requestId: requestId }); } }
            return true;
        }
        responseSession = requestId ? { getAppContent: function() { return session.getAppContent(); }, sendEvent: function(eventType, value) {
            var response = {}; Object.keys(value).forEach(function(key) { response[key] = value[key]; }); response.requestId = requestId; session.sendEvent(eventType, response);
        } } : session;
        try { actions[type](user, data, responseSession); }
        catch (error) {
            KnuddelsServer.getDefaultLogger().warn('[OnlyMen] Verwaltungsaktion fehlgeschlagen: ' + type + ': ' + error);
            try { responseSession.sendEvent('administrationError', { message: 'Die Aktion konnte nicht abgeschlossen werden. Dein Entwurf bleibt erhalten; bitte prüfe Eingaben und Verbindung.' }); } catch (ignored) {}
        }
        if (requestId) { try { session.sendEvent('administrationRequestCompleted', { requestId: requestId }); } catch (ignored) {} }
        return true;
    };
};
