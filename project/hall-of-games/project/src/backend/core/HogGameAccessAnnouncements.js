// Pflegt die automatischen Hinweise für gesperrte und wieder freigegebene Spiele.
HOG.core.createGameAccessAnnouncements = function (storage) {
  var KEY = 'hog:game-access-announcements', DEFAULTS = [
    { key: 'locked', label: 'Spiel gesperrt', text: '{{game}} ist vorübergehend gesperrt. Neue Partien sind gerade nicht möglich.' },
    { key: 'opened', label: 'Spiel wieder offen', text: '{{game}} ist wieder geöffnet. Neue Partien können jetzt wieder gestartet werden.' },
    { key: 'entry-unavailable', label: 'Spieleübersicht nicht verfügbar', text: 'Die Spieleübersicht konnte gerade nicht geöffnet werden. Bitte versuche /games später erneut. Bleibt sie leer, melde es bitte dem Channelteam.' }
  ];
  function persistence() { return storage || (KnuddelsServer.getPersistence ? KnuddelsServer.getPersistence() : null); }
  function read() { var value = persistence(), stored; if (!value || !value.getString) { return null; } try { stored = JSON.parse(value.getString(KEY, '')); } catch (error) { stored = null; } return stored; }
  function valid(entry, template) { return entry && entry.key === template.key && typeof entry.text === 'string' && entry.text.length >= 16 && entry.text.length <= 300 && (template.key === 'entry-unavailable' || entry.text.indexOf('{{game}}') >= 0); }
  function templates() { var stored = read(); return DEFAULTS.map(function (template, index) { return { key: template.key, label: template.label, text: Array.isArray(stored) && valid(stored[index], template) ? stored[index].text : template.text }; }); }
  function saveTemplates(next) {
    var value = persistence();
    // Bestehende Editoren mit zwei Spieltexten erhalten den neu ergänzten Einstiegstext.
    if (Array.isArray(next) && next.length === 2) { next = next.concat(templates().slice(2)); }
    if (!Array.isArray(next) || next.length !== DEFAULTS.length || !DEFAULTS.every(function (template, index) { return valid(next[index], template); })) { return { error: 'Für Sperrung und Freigabe wird je ein Text mit {{game}} benötigt; ergänze außerdem die Rückmeldung zum App-Einstieg.' }; }
    if (!value || !value.setString) { return { error: 'Die Spielmeldungen konnten nicht gespeichert werden.' }; }
    value.setString(KEY, JSON.stringify(next.map(function (entry) { return { key: entry.key, text: entry.text.replace(/^\s+|\s+$/g, '') }; })));
    return { templates: templates(), message: 'Die Texte für Spielzugang sind gespeichert.' };
  }
  function message(game, locked) { var template = templates()[locked ? 0 : 1].text; return template.replace(/\{\{game\}\}/g, game && game.title ? game.title : 'Dieses Spiel'); }
  return { templates: templates, saveTemplates: saveTemplates, message: message, entryUnavailableMessage: function () { return templates()[2].text; } };
};
