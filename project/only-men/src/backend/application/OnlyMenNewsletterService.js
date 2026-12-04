// Freiwillige Themenabos und manuelle, bestätigte Aussendungen ohne automatische Anmeldung.
OM.service.createNewsletterService = function(repository, profiles, eligibility) {
    var topics = [{ id: 'app', label: 'OnlyMen-Neuigkeiten', description: 'Neue Funktionen und wichtige Änderungen an deiner Kontaktlounge.' }, { id: 'channel', label: 'Channel-Ankündigungen', description: 'Redaktionelle Neuigkeiten und besondere Hinweise aus dem OnlyMen-Channel.' }], sending = false;
    function known(id) { return topics.some(function(topic) { return topic.id === id; }); }
    var historyTransfer = OM.core.createListTransfer('newsletterHistory', 'history');
    function reply(session, message, savedTopic) {
        var config = repository.load();
        session.sendEvent('newsletterAdministration', { topics: topics, sending: sending, message: message || '' });
        topics.forEach(function(topic) { var draft = (config.drafts || {})[topic.id] || { subject: '', text: '' }; session.sendEvent('newsletterDraft', { topic: topic.id, draft: draft, revision: OM.core.channelText.revision(draft), saved: savedTopic === topic.id }); });
        historyTransfer.send(session, (config.history || []).slice(-10).reverse(), '');
    }
    function preferences(user, session, message, success) { session.sendEvent('newsletterPreferences', { topics: topics, selected: repository.subscription(user).topics || [], message: message || '', success: success }); }
    function storeRecord(record) {
        var config = repository.load();
        config.history = (config.history || []).filter(function(entry) { return entry.id !== record.id; }); config.history.push(record); config.history = config.history.slice(-10); repository.save(config);
    }
    function finish(record, session) {
        sending = false; record.finishedAt = new Date().getTime();
        if (record.status === 'Versand läuft') { record.status = record.failed ? 'Mit Zustellfehlern abgeschlossen' : 'Abgeschlossen'; }
        storeRecord(record);
        try { reply(session, 'Newsletter abgeschlossen: ' + record.sent + ' versendet, ' + record.failed + ' fehlgeschlagen.'); } catch (error) { KnuddelsServer.getDefaultLogger().warn('[OnlyMen] Newsletter-Ergebnis bleibt in der Versandhistorie verfügbar.'); }
    }
    return {
        isSending: function() { return sending; },
        preferences: function(user, data, session) { preferences(user, session, ''); },
        subscribe: function(user, data, session) {
            if (Object.prototype.toString.call(data.topics) !== '[object Array]' || data.topics.length > topics.length || data.topics.some(function(id) { return !known(id); })) { preferences(user, session, 'Bitte wähle gültige Newsletter-Themen.', false); return; }
            if (data.enabled === true && !data.topics.length) { preferences(user, session, 'Wähle bitte mindestens ein Thema oder schalte den Newsletter auf Nein.', false); return; }
            repository.subscribe(user, data.enabled === false ? [] : topics.filter(function(topic) { return data.topics.indexOf(topic.id) >= 0; }).map(function(topic) { return topic.id; }));
            preferences(user, session, data.enabled !== false && data.topics.length ? 'Deine freiwillige Newsletter-Auswahl wurde gespeichert.' : 'Alle Newsletter abbestellt.', true);
        },
        refresh: function(user, data, session) { if (OM.util.mayManageApp(user)) { reply(session, ''); } },
        save: function(user, data, session) {
            var config;
            if (!OM.util.mayManageApp(user)) { return; }
            if (!known(data.topic) || !OM.core.channelText.validate(data.subject, ['Nick', 'Channel'], 80) || !OM.core.channelText.validate(data.text, ['Nick', 'Channel', 'Datenschutz'], 1500)) { throw new Error('Ungültige Newsletter-Vorlage.'); }
            config = repository.load(); config.drafts = config.drafts || {};
            if (data.expected && data.expected !== OM.core.channelText.revision(config.drafts[data.topic] || { subject: '', text: '' })) { reply(session, 'Neue Serverdaten vorhanden. Dein Entwurf bleibt erhalten; lade den aktuellen Stand vor dem Überschreiben bewusst neu.'); return; }
            config.drafts[data.topic] = { subject: data.subject.trim(), text: data.text.trim() }; repository.save(config);
            reply(session, 'Newsletter-Vorlage gespeichert.', data.topic);
        },
        send: function(user, data, session) {
            var config, draft, record;
            if (!OM.util.mayManageApp(user)) { return; }
            if (!known(data.topic) || data.confirmed !== true) { reply(session, 'Bitte bestätige den Versand einer gespeicherten Vorlage.'); return; }
            if (sending) { reply(session, 'Ein Newsletter wird bereits versendet.'); return; }
            if (!OM.core.channelText.validate(data.subject, ['Nick', 'Channel'], 80) || !OM.core.channelText.validate(data.text, ['Nick', 'Channel', 'Datenschutz'], 1500) || !data.subject.trim() || data.text.trim().length < 12) { reply(session, 'Bitte verwende einen Betreff und mindestens zwölf Zeichen Nachrichtentext mit gültigen Platzhaltern.'); return; }
            config = repository.load(); draft = { subject: data.subject.trim(), text: data.text.trim() };
            if ((config.history || []).some(function(entry) { return entry.topic === data.topic && new Date().getTime() - entry.startedAt < 60000; })) { reply(session, 'Bitte warte mindestens eine Minute vor einem weiteren Versand für dieses Thema.'); return; }
            record = { id: 'n' + new Date().getTime() + '-' + data.topic, topic: data.topic, subject: draft.subject, startedAt: new Date().getTime(), sent: 0, privateCount: 0, postCount: 0, failed: 0, status: 'Versand läuft' };
            config.history = (config.history || []).slice(-9); config.history.push(record); repository.save(config); sending = true;
            try { reply(session, 'Newsletter wird versendet …'); }
            catch (error) { KnuddelsServer.getDefaultLogger().warn('[OnlyMen] Newsletter läuft weiter; die Verwaltungssession ist nicht mehr erreichbar.'); }
            try {
                KnuddelsServer.getUserAccess().eachAccessibleUser(function(recipient) {
                    var text;
                    if (!OM.util.mayManageApp(user)) { record.status = 'Berechtigung verloren'; return false; }
                    if (!eligibility.isAllowed(recipient) || !profiles.hasAcceptedPrivacy(recipient) || (repository.subscription(recipient).topics || []).indexOf(data.topic) < 0) { return; }
                    try {
                        text = OM.core.channelText.render(draft.text, { Nick: recipient.getNick() }) + '\nNewsletter abbestellen: Öffne Newsletter in der OnlyMen-Leiste und speichere ohne Themenauswahl.';
                        if (recipient.isOnline()) { recipient.sendPrivateMessage(OM.core.channelText.render(draft.subject, { Nick: recipient.getNick() }) + '\n' + text); record.privateCount++; }
                        else { recipient.sendPostMessage(OM.core.channelText.render(draft.subject, { Nick: recipient.getNick() }), text); record.postCount++; }
                        record.sent++;
                    } catch (error) { record.failed++; }
                    storeRecord(record);
                }, { onEnd: function() { finish(record, session); } });
            } catch (error) { record.failed++; finish(record, session); }
        },
        recover: function() {
            var config = repository.load(), changed = false;
            (config.history || []).forEach(function(entry) { if (entry.status === 'Versand läuft') { entry.status = 'Durch Neustart unterbrochen; kein automatischer Neuversand'; changed = true; } });
            if (changed) { repository.save(config); }
        },
        clear: repository.clear
    };
};
