/* Selbst angelegte private Bot-Texte: revisionierte Einstellungen und gezielte Auslösung. */
MischWerkModules.attachPrivateBotTexts = function (runtime) {
    'use strict';
    var key = 'mischwerk.privateBotTexts.v1', cached = null, completed = [];
    function validate(rows) {
        if (!Array.isArray(rows) || rows.length > 6) { throw runtime.failure('Bis zu sechs private Texte sind möglich.'); }
        var seen = Object.create(null);
        return rows.map(function (row) {
            if (!row || typeof row.id !== 'string' || !/^[a-z0-9_-]{1,32}$/.test(row.id) || seen[row.id] ||
                    typeof row.enabled !== 'boolean' || ['join', 'command', 'manual'].indexOf(row.trigger) < 0) {
                throw runtime.failure('Bitte Namen und Auslöser der privaten Nachricht prüfen.');
            }
            var variants = row.variants === undefined ? [{enabled:true,text:row.text}] : row.variants;
            if (!Array.isArray(variants) || variants.length < 1 || variants.length > 3) { throw runtime.failure('Eine Nachricht benötigt ein bis drei Varianten.'); }
            variants = variants.map(function (variant) {
                if (!variant || typeof variant.enabled !== 'boolean' || typeof variant.text !== 'string' ||
                        variant.text.length > 300 || /[\x00-\x08\x0b-\x1f\x7f]/.test(variant.text) || (variant.enabled && !variant.text.trim())) {
                    throw runtime.failure('Bitte Text und Aktivierung der Varianten prüfen.');
                }
                return {enabled:variant.enabled, text:variant.text.replace(/\r\n?/g, '\n').replace(/^\s+|\s+$/g, '')};
            });
            if (row.enabled && !variants.some(function (variant) { return variant.enabled && variant.text; })) { throw runtime.failure('Eine aktive Nachricht benötigt eine aktive Variante.'); }
            seen[row.id] = true;
            return { id:row.id, enabled:row.enabled, trigger:row.trigger, variants:variants };
        });
    }
    runtime.readPrivateBotTexts = function () {
        if (cached) { return runtime.copy(cached); }
        var stored = KnuddelsServer.getPersistence().getObject(key, null), state = {version:1, revision:0, texts:[]};
        if (stored) {
            if (stored.version !== 1 || typeof stored.revision !== 'number' || stored.revision < 0 ||
                    !isFinite(stored.revision) || Math.floor(stored.revision) !== stored.revision) {
                throw runtime.failure('Gespeicherte private Bot-Texte sind ungültig.');
            }
            state = {version:1, revision:stored.revision, texts:validate(stored.texts)};
        }
        cached = state; return runtime.copy(state);
    };
    runtime.changePrivateBotTexts = function (user, data) {
        if (!runtime.canUseAdministration(user)) { throw runtime.failure('Keine Berechtigung für private Bot-Texte.'); }
        var previous = runtime.readPrivateBotTexts();
        if (data.expectedRevision !== previous.revision) { throw runtime.failure('Private Bot-Texte wurden inzwischen geändert. Bitte aktualisieren.'); }
        var next = {version:1, revision:previous.revision + 1, texts:validate(data.texts)};
        if (JSON.stringify(next).length > 8000) { throw runtime.failure('Die privaten Texte sind zusammen zu umfangreich. Bitte Texte kürzen.'); }
        KnuddelsServer.getPersistence().setObject(key, next); cached = next;
        return 'Private Bot-Texte gespeichert.';
    };
    function send(user, row) {
        var active = row.variants.filter(function (variant) { return variant.enabled && variant.text; });
        if (!active.length) { return; }
        var text = active[active.length === 1 ? 0 : Math.floor(Math.random() * active.length)].text.replace(/\{nick\}/g, function () { return runtime.nick(user); });
        user.sendPrivateMessage(runtime.formatChannelText(text, []));
    }
    runtime.sendPrivateJoinTexts = function (user) {
        try { runtime.readPrivateBotTexts().texts.forEach(function (row) {
            if (row.enabled && row.trigger === 'join') { try { send(user, row); } catch (error) { runtime.warn('PRIVATE_BOT_SEND'); } }
        }); } catch (error) { runtime.warn('PRIVATE_BOT_READ'); }
    };
    runtime.runPrivateBotCommand = function (user, id) {
        var found = runtime.readPrivateBotTexts().texts.filter(function (row) { return row.id === id && row.enabled && row.trigger === 'command'; })[0];
        if (!found) { throw runtime.failure('Diese private Bot-Nachricht ist nicht verfügbar.'); }
        send(user, found);
    };
    runtime.sendManualBotText = function (user, data) {
        var previous = completed.filter(function (row) { return row.userId === runtime.userId(user) && row.id === data.requestId; })[0];
        if (previous) { throw runtime.failure('Diese Versandanfrage wurde bereits bearbeitet.'); }
        var state = runtime.readPrivateBotTexts();
        if (data.expectedRevision !== state.revision) { throw runtime.failure('Die Nachricht wurde inzwischen geändert. Bitte aktualisieren.'); }
        var row = state.texts.filter(function (entry) { return entry.id === data.id && entry.enabled && entry.trigger === 'manual'; })[0];
        if (!row || typeof data.nick !== 'string' || !data.nick.trim() || data.nick.length > 50) { throw runtime.failure('Bitte eine aktive Nachricht und einen Empfänger auswählen.'); }
        var access = KnuddelsServer.getUserAccess(), nick = data.nick.trim();
        if (!access.exists(nick)) { throw runtime.failure('Der Empfänger ist nicht verfügbar.'); }
        var id = access.getUserId(nick);
        if (!access.mayAccess(id)) { throw runtime.failure('Die App darf diesen Empfänger nicht laden.'); }
        var recipient = access.getUserById(id);
        if (!recipient || !recipient.isOnline() || recipient.getUserType() !== UserType.Human) { throw runtime.failure('Der Empfänger ist nicht online oder nicht verfügbar.'); }
        completed.push({userId:runtime.userId(user), id:data.requestId}); if (completed.length > 100) { completed.shift(); }
        send(recipient, row); return 'Private Nachricht gesendet.';
    };
};
