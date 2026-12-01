/* Channel-Thema per berechtigtem Befehl und gemeinsame Bot-Einstellungen für Verwaltung/Website. */
MischWerkModules.attachChannelTextSettings = function (runtime) {
    'use strict';
    function buttonCount(text) {
        return (text.match(/°>\{button\}/g) || []).length +
            (text.match(/°>https?:\/\/[^°<>]*\/img\/welcome\/(?:lieblingschannel|mitmachen|channelinfo)\.png(?:[?#][^°<>]*)?<>--<>\|[^°<>]+<°/g) || []).length;
    }
    function topicImage(name, target) {
        var url = String(KnuddelsServer.getFullImagePath('img/welcome/' + name + '.png'));
        if (url.length > 2000 || !/^https?:\/\/[^/?#\s]+\/[^\s]*\.png(?:[?#][^\s]*)?$/.test(url) || /[\s°<>|\\]/.test(url)) {
            throw new Error('Topic image path');
        }
        return '°>' + url + '<>--<>|' + target + '<°';
    }
    function radioTopic() {
        // Sendertext und Bildbuttons getrennt zentrieren; ein leerer Absatz schafft Abstand.
        return '°>CENTER<°°[230,199,123]°Radio MischWerk°[232,232,232]° – Dein Mix aus Musik und guter Laune!°#r°°#r°°>CENTER<°' +
            topicImage('lieblingschannel', '/edit setlmc') + ' ' +
            topicImage('mitmachen', 'https://www.radio-mischwerk.de') + ' ' +
            topicImage('channelinfo', '/info') + '°#r°°>LEFT<°';
    }
    function verifyButtons(information, expected, reply) {
        try {
            var stored = String(information.getTopic());
            var counts = 'Button-Elemente: ' + buttonCount(stored) + ' von ' + buttonCount(expected) + '.';
            if (stored !== expected) {
                return 'Das Channel-Thema wurde übergeben. Knuddels liefert einen veränderten Text zurück. ' + counts;
            }
            return reply + ' Rücklesen unverändert. ' + counts + ' Anzeige und Klicks sind damit noch nicht geprüft.';
        } catch (error) {
            runtime.warn('CHANNEL_TOPIC_READ', error);
            return 'Das Channel-Thema wurde übergeben. Das gespeicherte Ergebnis konnte nicht geprüft werden.';
        }
    }
    runtime.changeChannelTexts = function (user, data) {
        if (!runtime.canUseAdministration(user)) { throw runtime.failure('Keine Berechtigung für die Bot-Text-Verwaltung.'); }
        if (runtime.shuttingDown) { throw runtime.failure('MischWerk startet gerade neu. Bitte später versuchen.'); }
        var previous = runtime.readChannelTexts();
        if (typeof data.expectedRevision !== 'number' || data.expectedRevision !== previous.revision) {
            throw runtime.failure('Die Bot-Texte wurden inzwischen geändert. Bitte aktualisieren und deine Eingabe prüfen.');
        }
        if ((data.textEnabled === undefined && previous.textEnabled.some(function (enabled) { return !enabled; })) ||
            (data.primaryEnabled === undefined && previous.primaryEnabled.some(function (enabled) { return !enabled; })) ||
            (data.alternatives === undefined && previous.alternatives.some(function (rows) { return rows.length > 0; }))) {
            throw runtime.failure('Bitte die Verwaltung neu öffnen, damit Textvarianten und Einstellungen erhalten bleiben.');
        }
        var valid = runtime.validateChannelTexts(data);
        var next = { version:1, revision:previous.revision + 1, enabled:valid.enabled, interval:valid.interval,
            texts:valid.texts, textEnabled:valid.textEnabled, primaryEnabled:valid.primaryEnabled, alternatives:valid.alternatives, smileys:previous.smileys, cursor:0, nextAt:valid.enabled ? runtime.now() + valid.interval * 60000 : 0 };
        if (JSON.stringify({revision:next.revision, enabled:next.enabled, interval:next.interval, texts:next.texts, textEnabled:next.textEnabled, primaryEnabled:next.primaryEnabled, alternatives:next.alternatives, nextAt:next.nextAt}).length > 8000) {
            throw runtime.failure('Die Bot-Texte sind zusammen zu umfangreich. Bitte Texte kürzen.');
        }
        runtime.storeChannelTexts(next);
        runtime.restartChannelTexts();
        return next.enabled ? 'Bot-Texte gespeichert. Erste Ausgabe in ' + next.interval + ' Minuten.' :
            'Bot-Texte gespeichert. Automatische Ausgabe ist ausgeschaltet.';
    };

    runtime.setTopicCommand = function (user, params) {
        var reply;
        try {
            if (!runtime.online(user)) {
                throw runtime.failure('Bitte verwende /settopic TEXT im MischWerk-Channel.');
            }
            if (!runtime.canUseAdministration(user)) {
                throw runtime.failure('Nur Otterchen als Channelinhaber und Polaroid dürfen das Channel-Thema ändern.');
            }
            if (runtime.shuttingDown) {
                var notice = runtime.renderBotTemplate('restart', 'MischWerk wird gerade neu gestartet. Bitte versuche es gleich erneut.');
                if (notice !== null) { user.sendPrivateMessage(notice); } return;
            }
            var topic = params === undefined || params === null ? '' : String(params);
            var option = topic.replace(/^\s+|\s+$/g, '').toLowerCase();
            if (option === '--buttons') { topic = radioTopic(); }
            else if (option.indexOf('--') === 0 && option !== '--pruefen') {
                throw runtime.failure('Bitte verwende /settopic TEXT, /settopic --buttons oder /settopic --pruefen.');
            }
            if (!topic.replace(/^\s+|\s+$/g, '')) {
                throw runtime.failure('Bitte verwende /settopic TEXT mit einem nichtleeren Channel-Thema.');
            }
            if (topic.length > 2500) {
                throw runtime.failure('Das Channel-Thema darf einschließlich KCode höchstens 2.500 Zeichen enthalten.');
            }
            var information = KnuddelsServer.getChannel().getChannelConfiguration().getChannelInformation();
            var previous = String(information.getTopic());
            if (option === '--pruefen') {
                reply = 'Gespeichertes Channel-Thema: ' + previous.length + ' Zeichen; Button-Elemente: ' +
                    buttonCount(previous) + '. Anzeige und Klicks werden dabei nicht geprüft.';
            } else {
                if (previous === topic) {
                    reply = 'Dieses Channel-Thema ist bereits eingestellt.';
                } else {
                    information.setTopic(topic, true);
                    reply = 'Das Channel-Thema wurde aktualisiert.';
                }
                if (buttonCount(topic) > 0) { reply = verifyButtons(information, topic, reply); }
            }
        } catch (error) {
            if (!error.publicMessage) { runtime.warn('CHANNEL_TOPIC', error); }
            reply = error.publicMessage || (option === '--pruefen' ?
                'Das gespeicherte Channel-Thema konnte gerade nicht geprüft werden. Bitte versuche es erneut.' :
                'Das Channel-Thema konnte gerade nicht geändert werden. Bitte versuche es erneut.');
        }
        // Eine fehlgeschlagene Privatantwort darf keinen zweiten Setzversuch auslösen.
        try { user.sendPrivateMessage(reply); }
        catch (replyError) { runtime.warn('CHANNEL_TOPIC_REPLY', replyError); }
    };
};
