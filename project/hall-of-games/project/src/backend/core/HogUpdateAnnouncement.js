// Verwaltet die zwei redaktionell pflegbaren Mitteilungen eines kontrollierten HOG-Neustarts.
HOG.core.createUpdateAnnouncement = function (storage, platform) {
  var PUBLIC_KEY = 'hog:update-announcement', BUTLER_KEY = 'hog:update-butler-message', DEFAULT_PUBLIC = '🔄 _Hall of Games wird aktualisiert._ Neue Lobbys sind bis zum Neustart gesperrt; offene Lobbys wurden geschlossen.', DEFAULT_BUTLER = '🔄 Hall of Games wird aktualisiert und ist gleich wieder da.';
  function server() { return platform || (typeof KnuddelsServer !== 'undefined' ? KnuddelsServer : null); }
  function persistence() { var value = server(); return storage || (value && value.getPersistence ? value.getPersistence() : null); }
  function clean(text) { return String(text || '').replace(/\r?\n/g, ' ').replace(/^\s+|\s+$/g, '').slice(0, 260); }
  function stored(key, fallback) { var value = persistence(), current = value && value.getString ? clean(value.getString(key, fallback)) : fallback; return current.length >= 20 ? current : fallback; }
  function text() { return stored(PUBLIC_KEY, DEFAULT_PUBLIC); }
  function butlerText() { return stored(BUTLER_KEY, DEFAULT_BUTLER); }
  function save(value) { var next = clean(value), data = persistence(); if (next.length < 20) { return { error: 'Die öffentliche Update-Ansage muss mindestens 20 Zeichen enthalten.' }; } if (!data || !data.setString) { return { error: 'Die öffentliche Update-Ansage konnte nicht gespeichert werden.' }; } data.setString(PUBLIC_KEY, next); return { text: text(), message: 'Öffentliche Update-Ansage gespeichert.' }; }
  function saveButler(value) { var next = clean(value), data = persistence(); if (next.length < 20) { return { error: 'Die Butler-Meldung muss mindestens 20 Zeichen enthalten.' }; } if (!data || !data.setString) { return { error: 'Die Butler-Meldung konnte nicht gespeichert werden.' }; } data.setString(BUTLER_KEY, next); return { text: butlerText(), message: 'Butler-Meldung gespeichert.' }; }
  function publish() { var value = server(), bot = value && value.getDefaultBotUser && value.getDefaultBotUser(); if (bot && bot.sendPublicMessage) { bot.sendPublicMessage(HOG.core.linkChannelCommands(text())); return true; } return false; }
  return { text: text, butlerText: butlerText, save: save, saveButler: saveButler, publish: publish };
};
