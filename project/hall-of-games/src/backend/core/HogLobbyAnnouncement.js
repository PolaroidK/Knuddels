// Formuliert die redaktionell pflegbare öffentliche Ankündigung offener Mehrspieler-Lobbys.
HOG.core.createLobbyAnnouncement = function (storage) {
  var KEY = 'hog:lobby-announcement', DEFAULT = '{{player}} hat eine Lobby für _{{game}}_ geöffnet 🎮. {{join}}';
  function persistence() { return storage || (KnuddelsServer.getPersistence ? KnuddelsServer.getPersistence() : null); }
  function clean(value) { return String(value || '').replace(/\r?\n/g, ' ').replace(/^\s+|\s+$/g, '').slice(0, 300); }
  function valid(value) { return value.length >= 30 && ['{{player}}', '{{game}}', '{{join}}'].every(function (token) { return value.indexOf(token) >= 0; }); }
  function image(gameId) { try { return KnuddelsServer.getFullImagePath('assets/nicklist/' + String(gameId) + '.png'); } catch (error) { return ''; } }
  function gameTitle(config) { var icon = image(config && config.gameId), title = config && config.title ? String(config.title) : 'Dieses Spiel'; return icon ? '°>' + icon + '<° ' + title : title; }
  function text() { var value = persistence(), stored = value && value.getString ? clean(value.getString(KEY, DEFAULT)) : DEFAULT; return valid(stored) ? stored : DEFAULT; }
  function save(value) { var next = clean(value), data = persistence(); if (!valid(next)) { return { error: 'Die Lobby-Ankündigung benötigt {{player}}, {{game}} und {{join}}.' }; } if (!data || !data.setString) { return { error: 'Die Lobby-Ankündigung konnte nicht gespeichert werden.' }; } data.setString(KEY, next); return { text: text(), message: 'Lobby-Ankündigung gespeichert.' }; }
  function playerLink(user) { return user && user.getProfileLink ? user.getProfileLink(user.getNick()) : 'Jemand'; }
  function joinLink(config, entry) { return '°>Jetzt beitreten|/join ' + config.gameId + ' ' + entry.id + '<°'; }
  return {
    announce: function (user, config, entry) {
      var bot = KnuddelsServer.getDefaultBotUser ? KnuddelsServer.getDefaultBotUser() : null;
      if (!bot || !bot.sendPublicMessage || !entry || !entry.settings || entry.settings.private) { return false; }
      bot.sendPublicMessage(text().replace(/\{\{player\}\}/g, playerLink(user)).replace(/\{\{game\}\}/g, gameTitle(config)).replace(/\{\{join\}\}/g, joinLink(config, entry)));
      return true;
    }, text: text, save: save
  };
};
