// Verwaltet benannte Vorlagen für tatsächliche OnlyMen-Ereignisse.
OM.service.createBotTexts = function(repository) {
    var definitions = OM.core.botTextDefinitions;
    function definition(key) { return definitions.filter(function(entry) { return entry.key === key; })[0]; }
    function variants(key) {
        var stored = repository.load(), entry = definition(key), values = stored.templates && stored.templates[key];
        return values ? values.filter(function(text) { return typeof text === 'string' && !!text.trim(); }).slice(0, 12) : entry.defaults.slice();
    }
    function reply(session, key, message, saved) {
        var entry = definition(key);
        var values = variants(key);
        session.sendEvent('botTextEntry', { key: key, label: entry.label, tokens: entry.tokens, greeting: !!entry.greeting, single: !!entry.single,
            limit: entry.single ? Math.max(1, values.length) : 12, variants: values, revision: OM.core.channelText.revision(values), message: message || '', saved: !!saved });
    }
    return {
        greetingsEnabled: function() { return repository.load().greetingsEnabled === true; },
        render: function(key, values) {
            var texts = variants(key).filter(function(text) { return !!text; });
            return texts.length ? OM.core.channelText.render(texts[Math.floor(Math.random() * texts.length)], values) : '';
        },
        refresh: function(user, data, session) {
            if (!OM.util.mayManageApp(user)) { return; }
            session.sendEvent('greetingSettings', { enabled: repository.load().greetingsEnabled === true });
            definitions.forEach(function(entry) { reply(session, entry.key, ''); });
        },
        save: function(user, data, session) {
            var entry = definition(data.key), stored, texts;
            if (!OM.util.mayManageApp(user)) { return; }
            if (!entry || Object.prototype.toString.call(data.variants) !== '[object Array]' || data.variants.length < 1 || data.variants.length > (entry.single ? Math.max(1, variants(entry.key).length) : 12)) { throw new Error('Ungültige Bottextvorlage.'); }
            if (data.expected && data.expected !== OM.core.channelText.revision(variants(entry.key))) { reply(session, entry.key, 'Neue Serverdaten vorhanden. Dein Entwurf bleibt erhalten; lade den aktuellen Stand vor dem Überschreiben bewusst neu.', false); return; }
            if (data.variants.some(function(text) { return !OM.core.channelText.validate(text, entry.tokens, 300); })) {
                reply(session, entry.key, 'Bitte verwende höchstens 300 Zeichen und nur die angegebenen Platzhalter.', false); return;
            }
            texts = data.variants.map(function(text) { return text.replace(/^\s+|\s+$/g, ''); });
            if (entry.greeting && texts.some(function(text) { return !!text && text.indexOf('{Nick}') < 0; })) { reply(session, entry.key, 'Jede Begrüßung benötigt den Platzhalter {Nick}.', false); return; }
            if ((entry.key === 'interest' || entry.key === 'report' || entry.key === 'updateRestart') && !texts.some(function(text) { return !!text; })) {
                reply(session, entry.key, 'Für dieses Ereignis muss mindestens eine Variante erhalten bleiben.', false); return;
            }
            stored = repository.load(); stored.templates = stored.templates || {}; stored.templates[entry.key] = texts;
            repository.save(stored); reply(session, entry.key, 'Bottext gespeichert.', true);
        },
        saveGreetingSettings: function(user, data, session) {
            var stored;
            if (!OM.util.mayManageApp(user)) { return; }
            if (typeof data.enabled !== 'boolean') { throw new Error('Ungültige Begrüßungseinstellung.'); }
            stored = repository.load(); stored.greetingsEnabled = data.enabled; repository.save(stored);
            session.sendEvent('greetingSettings', { enabled: data.enabled, saved: true, message: data.enabled ? 'Öffentliche Begrüßungen aktiviert.' : 'Öffentliche Begrüßungen pausiert.' });
        }
    };
};
