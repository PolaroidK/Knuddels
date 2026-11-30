// Speichert Erklärtexte und sendet manuelle oder regelmäßig zufällige öffentliche Hinweise.
OM.service.createBotAnnouncements = function(repository) {
    var defaults = [
        'Entdecke die Kontaktanzeigen über „Entdecken“ in der OnlyMen-Leiste.',
        'Unter „Mein Profil“ gestaltest du deine eigene Kontaktanzeige. Jede Profilangabe ist freiwillig.',
        'Zeige Interesse an einer Kontaktanzeige über „Interesse“. Respektiere dabei immer die Grenzen anderer.',
        'Wenn etwas nicht in Ordnung ist, nutze „Melden“. Deine Meldung wird vertraulich bearbeitet.'
    ];
    var transfer = OM.core.createListTransfer('botAnnouncementTemplates', 'templates');
    function current() {
        var stored = repository.load() || {}, messages = stored.messages ? stored.messages.filter(function(text) { return typeof text === 'string' && !!text.trim(); }).slice(0, 12) : defaults.slice();
        return { enabled: stored.enabled === true, intervalMinutes: Math.max(15, Math.min(180, Number(stored.intervalMinutes) || 60)),
            nextAt: Number(stored.nextAt) || 0, lastSentAt: Number(stored.lastSentAt) || 0,
            lastOutcome: stored.lastOutcome || '', lastError: stored.lastError || '', messages: messages };
    }
    function ready(config) { return config.messages.filter(function(text) { return !!text; }); }
    function send(text) {
        if (!OM.core.reservePublicMessage(new Date().getTime())) { throw new Error('Zu viele öffentliche Nachrichten. Bitte warte kurz.'); }
        KnuddelsServer.getDefaultBotUser().sendPublicMessage(OM.core.channelText.render(text, {}));
    }
    function publish(config) { var messages = ready(config); send(messages[Math.floor(Math.random() * messages.length)]); }
    var schedule = OM.core.createPublicMessageSchedule(current, repository.save, function(config) { return ready(config).length > 0; }, publish);
    function reply(session, message, saved, sent) {
        var config = current();
        session.sendEvent('botAnnouncementSettings', { enabled: config.enabled, intervalMinutes: config.intervalMinutes,
            nextAt: config.enabled && ready(config).length ? config.nextAt : 0, lastSentAt: config.lastSentAt,
            lastOutcome: config.lastOutcome, lastError: config.lastError, revision: OM.core.channelText.revision(config.messages), message: message || '', saved: !!saved, sent: !!sent });
    }
    return {
        start: schedule.start, stop: schedule.stop,
        refresh: function(user, data, session) {
            if (!OM.util.mayManageApp(user)) { return; }
            reply(session, ''); transfer.send(session, current().messages, '');
        },
        saveSettings: function(user, data, session) {
            var config, interval = Number(data.intervalMinutes), reset;
            if (!OM.util.mayManageApp(user)) { return; }
            if (typeof data.enabled !== 'boolean' || !isFinite(interval) || interval % 1 || interval < 15 || interval > 180) { reply(session, 'Bitte wähle einen festen Abstand zwischen 15 und 180 Minuten.'); return; }
            config = current();
            if (data.enabled && !ready(config).length) { reply(session, 'Speichere zuerst mindestens einen Erklärungstext.'); return; }
            reset = config.enabled !== data.enabled || config.intervalMinutes !== interval;
            config.enabled = data.enabled; config.intervalMinutes = interval; if (!config.enabled) { config.nextAt = 0; }
            repository.save(config); schedule.refresh(reset); reply(session, 'Versandeinstellungen für Botnachrichten gespeichert.', true);
        },
        saveTemplate: function(user, data, session) {
            var config, messages;
            if (!OM.util.mayManageApp(user)) { return; }
            if (Object.prototype.toString.call(data.messages) !== '[object Array]' || data.messages.length < 1 || data.messages.length > 12 || data.messages.some(function(text) { return !OM.core.channelText.validate(text, ['Channel', 'Datenschutz'], 300); })) { throw new Error('Bitte verwende ein bis zwölf gültige Nachrichtentexte.'); }
            config = current();
            if (data.expected && data.expected !== OM.core.channelText.revision(config.messages)) { reply(session, 'Neue Serverdaten vorhanden. Dein lokaler Entwurf bleibt erhalten.'); return; }
            messages = data.messages.map(function(text) { return text.trim(); }).filter(function(text) { return !!text; }); config.messages = messages;
            repository.save(config); schedule.refresh(false);
            session.sendEvent('botAnnouncementTemplateSaved', { messages: messages, revision: OM.core.channelText.revision(messages), message: 'Hinweisreihe gespeichert.' }); reply(session, '');
        },
        sendNow: function(user, data, session) {
            var text, config, messages;
            if (!OM.util.mayManageApp(user)) { return; }
            if (data.confirmed !== true) { reply(session, 'Bitte bestätige die öffentliche Aussendung.'); return; }
            config = current();
            messages = ready(config); text = typeof data.message === 'string' ? data.message : messages[Math.floor(Math.random() * messages.length)];
            if (typeof text !== 'string' || !text.trim() || !OM.core.channelText.validate(text, ['Channel', 'Datenschutz'], 300)) { reply(session, 'Bitte verwende eine Nachricht bis 300 Zeichen mit gültigen Platzhaltern.'); return; }
            send(text); config.lastSentAt = new Date().getTime(); config.nextAt = config.lastSentAt + config.intervalMinutes * 60000; config.lastOutcome = 'Manuell gesendet'; config.lastError = ''; repository.save(config); schedule.refresh(false);
            reply(session, 'Die Botnachricht wurde öffentlich gesendet.', false, true);
        }
    };
};
