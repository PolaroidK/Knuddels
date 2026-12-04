// Verwaltet drei Partnerchannel mit je vier zufällig ausgewählten Werbevarianten.
OM.service.createPartnerAdvertising = function(repository) {
    function current() {
        var stored = repository.load() || {}, partners = [], i, entry;
        for (i = 0; i < 3; i++) {
            entry = stored.partners && stored.partners[i];
            partners.push(entry && typeof entry.channel === 'string' && entry.messages ? { channel: entry.channel, enabled: entry.enabled !== false, messages: entry.messages.filter(function(text) { return typeof text === 'string' && !!text.trim(); }).slice(0, 4) } : { channel: '', enabled: true, messages: [] });
        }
        return { enabled: stored.enabled === true, intervalMinutes: Math.max(15, Math.min(180, Number(stored.intervalMinutes) || 60)),
            nextAt: Number(stored.nextAt) || 0, lastSentAt: Number(stored.lastSentAt) || 0,
            lastOutcome: stored.lastOutcome || '', lastError: stored.lastError || '', partners: partners };
    }
    function ready(config) { return config.partners.filter(function(entry) { return entry.enabled !== false && entry.channel && entry.messages.some(function(text) { return !!text; }); }); }
    function publish(config) {
        var partners = ready(config), partner, texts, text, link;
        if (!partners.length) { throw new Error('Keine Partnerwerbung hinterlegt.'); }
        partner = partners[Math.floor(Math.random() * partners.length)];
        texts = partner.messages.filter(function(value) { return !!value; }); text = texts[Math.floor(Math.random() * texts.length)];
        link = '°>' + partner.channel.escapeKCode() + '|/go ' + partner.channel + '<°';
        text = !/\{Channel(?::[^{}]+)?\}/.test(text) ? link + ': ' + OM.core.channelText.render(text, {}, partner.channel) : OM.core.channelText.render(text, {}, partner.channel);
        if (!OM.core.reservePublicMessage(new Date().getTime())) { throw new Error('Zu viele öffentliche Nachrichten. Bitte warte kurz.'); }
        KnuddelsServer.getDefaultBotUser().sendPublicMessage(text);
    }
    var schedule = OM.core.createPublicMessageSchedule(current, repository.save, function(config) { return ready(config).length > 0; }, publish);
    function reply(session, message, saved) {
        var config = current();
        session.sendEvent('partnerAdvertisingSettings', { enabled: config.enabled, intervalMinutes: config.intervalMinutes,
            nextAt: config.enabled && ready(config).length ? config.nextAt : 0, lastSentAt: config.lastSentAt,
            activePartners: ready(config).length, lastOutcome: config.lastOutcome, lastError: config.lastError, message: message || '', saved: !!saved });
    }
    function partnerReply(session, index, message, saved) { var partner = current().partners[index]; session.sendEvent('partnerAdvertisingEntry', { index: index, partner: partner, revision: OM.core.channelText.revision(partner), message: message || '', saved: !!saved }); }
    return {
        start: schedule.start, stop: schedule.stop,
        refresh: function(user, data, session) {
            var i; if (!OM.util.mayManageApp(user)) { return; }
            reply(session, ''); for (i = 0; i < 3; i++) { partnerReply(session, i, ''); }
        },
        saveSettings: function(user, data, session) {
            var config, interval = Number(data.intervalMinutes), reset;
            if (!OM.util.mayManageApp(user)) { return; }
            if (typeof data.enabled !== 'boolean' || !isFinite(interval) || interval % 1 || interval < 15 || interval > 180) { reply(session, 'Bitte wähle einen festen Abstand zwischen 15 und 180 Minuten.'); return; }
            config = current();
            if (data.enabled && !ready(config).length) { reply(session, 'Speichere zuerst mindestens einen Partnerchannel mit Werbetext.'); return; }
            reset = config.intervalMinutes !== interval || config.enabled !== data.enabled;
            config.enabled = data.enabled; config.intervalMinutes = interval; if (!config.enabled) { config.nextAt = 0; }
            repository.save(config); schedule.refresh(reset); reply(session, 'Versandeinstellungen gespeichert.', true);
        },
        savePartner: function(user, data, session) {
            var index = Number(data.index), messages, channel, config;
            if (!OM.util.mayManageApp(user)) { return; }
            if (!isFinite(index) || index % 1 || index < 0 || index > 2) { throw new Error('Ungültiger Partnerchannel.'); }
            if (typeof data.channel !== 'string' || data.channel.length > 50 || /[\r\n\t°<>|]/.test(data.channel) || Object.prototype.toString.call(data.messages) !== '[object Array]' || data.messages.length > 4) { partnerReply(session, index, 'Bitte verwende einen Channelnamen bis 50 Zeichen und bis zu vier Textvarianten.'); return; }
            channel = data.channel.replace(/^\s+|\s+$/g, ''); config = current();
            if (data.expected && data.expected !== OM.core.channelText.revision(config.partners[index])) { partnerReply(session, index, 'Neue Serverdaten vorhanden. Dein Entwurf bleibt erhalten.'); return; }
            messages = data.messages.map(function(value) { return typeof value === 'string' ? value.replace(/^\s+|\s+$/g, '') : null; });
            if (messages.some(function(value) { return !OM.core.channelText.validate(value, ['Channel'], 300); }) || (!channel && messages.some(function(value) { return !!value; })) || (data.enabled !== undefined && typeof data.enabled !== 'boolean')) { partnerReply(session, index, 'Bitte nenne den Channel und verwende bis zu 300 Zeichen je Text mit dem Platzhalter {Channel}.'); return; }
            config = current(); config.partners[index] = { channel: channel, messages: messages.map(function(text) { return text.replace(/°>([^|<]*)\|\/go ([^<]*)<°/g, function(all, label, target) { return target === channel || target === config.partners[index].channel ? label === target ? '{Channel}' : '{Channel:' + label.replace(/[°<>|{}]/g, '') + '}' : all; }); }), enabled: typeof data.enabled === 'boolean' ? data.enabled : config.partners[index].enabled !== false };
            repository.save(config); schedule.refresh(false); partnerReply(session, index, 'Partnerchannel ' + (index + 1) + ' gespeichert.', true); reply(session, '');
        },
        sendNow: function(user, data, session) {
            var config;
            if (!OM.util.mayManageApp(user)) { return; }
            if (data.confirmed !== true) { reply(session, 'Bitte bestätige die öffentliche Aussendung.'); return; }
            config = current();
            if (!ready(config).length) { reply(session, 'Noch keine aktive Partnerwerbung hinterlegt.'); return; }
            publish(config); config.lastSentAt = new Date().getTime(); config.nextAt = config.lastSentAt + config.intervalMinutes * 60000; config.lastOutcome = 'Manuell gesendet'; config.lastError = ''; repository.save(config); schedule.refresh(false);
            reply(session, 'Eine zufällige Partnerwerbung wurde öffentlich gesendet.');
        }
    };
};
