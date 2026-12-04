/* Pflegbare Vorlagen für bestehende Bot-Nachrichten; Standardverhalten bleibt erhalten. */
MischWerkModules.attachBotTemplates = function (runtime) {
    'use strict';
    var key = 'mischwerk.botTemplates.v1', cached = null;
    var definitions = [
        {id:'greeting', group:'public', label:'Begrüßung', text:'Willkommen bei Radio MischWerk, {nick}. Viel Spaß beim Zuhören.'},
        {id:'start', group:'public', label:'Sendungsbeginn', text:'🎙️ {nick} betritt das Studio – ab jetzt live ON AIR bei Radio MischWerk!'},
        {id:'end', group:'public', label:'Sendungsende', text:'🎙️ {nick} verlässt das Studio – danke fürs Zuhören und bis zum nächsten Mal bei Radio MischWerk!'},
        {id:'handover', group:'public', label:'Übergabe', text:'🎙️ {vorherigerNick} macht Platz im Studio – {nick} ist jetzt live ON AIR bei Radio MischWerk!'},
        {id:'restart', group:'private', label:'App wird neu gestartet', text:'MischWerk wird gerade neu gestartet. Bitte versuche es gleich erneut.'}
    ];
    function defaults() { return definitions.map(function (item) { return {id:item.id, enabled:true, variants:[{enabled:true, text:item.text}]}; }); }
    function validate(rows) {
        if (!Array.isArray(rows) || rows.length !== definitions.length) { throw runtime.failure('Bitte alle Nachrichtenvorlagen prüfen.'); }
        return definitions.map(function (definition, index) {
            var row = rows[index];
            if (!row || row.id !== definition.id || typeof row.enabled !== 'boolean') {
                throw runtime.failure('Bitte Text und Aktivierung der Nachrichtenvorlagen prüfen.');
            }
            var variants = row.variants === undefined ? [{enabled:true, text:row.text}] : row.variants;
            if (!Array.isArray(variants) || variants.length < 1 || variants.length > 3) { throw runtime.failure('Eine Nachricht benötigt ein bis drei Varianten.'); }
            variants = variants.map(function (variant) {
                if (!variant || typeof variant.enabled !== 'boolean' || typeof variant.text !== 'string' ||
                        variant.text.length > 500 || /[\x00-\x08\x0b-\x1f\x7f]/.test(variant.text) || (variant.enabled && !variant.text.trim())) {
                    throw runtime.failure('Bitte Text und Aktivierung der Varianten prüfen.');
                }
                return {enabled:variant.enabled, text:variant.text.replace(/\r\n?/g, '\n')};
            });
            if (row.enabled && !variants.some(function (variant) { return variant.enabled && variant.text.trim(); })) { throw runtime.failure('Eine aktive Nachricht benötigt eine aktive Variante.'); }
            return {id:row.id, enabled:row.enabled, variants:variants};
        });
    }
    runtime.readBotTemplates = function () {
        if (cached) { return runtime.copy(cached); }
        var stored = KnuddelsServer.getPersistence().getObject(key, null), state = {version:1, revision:0, rows:defaults()};
        if (stored) {
            if (stored.version !== 1 || typeof stored.revision !== 'number' || !isFinite(stored.revision) ||
                    stored.revision < 0 || Math.floor(stored.revision) !== stored.revision) { throw runtime.failure('Nachrichtenvorlagen sind ungültig.'); }
            state = {version:1, revision:stored.revision, rows:validate(stored.rows)};
        }
        cached = state; return runtime.copy(state);
    };
    runtime.botTemplatesView = function () {
        var state = runtime.readBotTemplates();
        return {revision:state.revision, rows:state.rows.map(function (row, index) {
            return {id:row.id, group:definitions[index].group, label:definitions[index].label, enabled:row.enabled, variants:row.variants};
        })};
    };
    runtime.changeBotTemplates = function (user, data) {
        if (!runtime.canUseAdministration(user)) { throw runtime.failure('Keine Berechtigung für Nachrichtenvorlagen.'); }
        var previous = runtime.readBotTemplates();
        if (data.expectedRevision !== previous.revision) { throw runtime.failure('Nachrichtenvorlagen wurden inzwischen geändert. Bitte aktualisieren.'); }
        var next = {version:1, revision:previous.revision + 1, rows:validate(data.rows)};
        if (JSON.stringify(next).length > 8000) { throw runtime.failure('Die Vorlagen sind zusammen zu umfangreich. Bitte Texte kürzen.'); }
        KnuddelsServer.getPersistence().setObject(key, next); cached = next;
        return 'Nachrichtenvorlagen gespeichert.';
    };
    runtime.renderBotTemplate = function (id, original, values) {
        var definition, entry, state;
        try {
            state = runtime.readBotTemplates();
            definitions.forEach(function (item, index) { if (item.id === id) { definition = item; entry = state.rows[index]; } });
            if (!entry || !definition) { return original; }
            if (!entry.enabled) { return null; }
            var active = entry.variants.filter(function (variant) { return variant.enabled && variant.text.trim(); });
            if (!active.length) { return null; }
            var text = active[active.length === 1 ? 0 : Math.floor(Math.random() * active.length)].text;
            if (text === definition.text) { return original; }
            var result = '', offset = 0, match, tokens = /\{(nick|vorherigerNick)\}/g;
            while ((match = tokens.exec(text)) !== null) {
                result += text.slice(offset, match.index).escapeKCode();
                result += values && values[match[1]] !== undefined ? values[match[1]] : match[0].escapeKCode();
                offset = match.index + match[0].length;
            }
            return result + text.slice(offset).escapeKCode();
        } catch (error) { runtime.warn('BOT_TEMPLATE'); return null; }
    };
};
