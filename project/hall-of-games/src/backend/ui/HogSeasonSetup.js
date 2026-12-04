// Öffnet und verarbeitet den ausschließlich für MCMs bestimmten Saison-Dialog.
HOG.ui.createSeasonSetup = function (season, catalog) {
  var sessions = {};
  function id(user) { return String(user.getUserId()); }
  function tell(user, text) { var bot = KnuddelsServer.getDefaultBotUser ? KnuddelsServer.getDefaultBotUser() : null; if (bot && bot.sendPrivateMessage) { bot.sendPrivateMessage(text, [user]); } }
  function allowed(user) { return !!(user && user.isChannelModerator && user.isChannelModerator()); }
  function configuredGames(data) {
    var available = catalog.list().map(function (game) { return game.id; }), selected = data && data.games;
    if (!Array.isArray(selected)) { return []; }
    return selected.filter(function (gameId, index, all) { return available.indexOf(gameId) !== -1 && all.indexOf(gameId) === index; });
  }
  function close(user) { var current = sessions[id(user)]; delete sessions[id(user)]; try { if (current && current.remove) { current.remove(); } } catch (error) {} }
  function open(user) {
    var file, view;
    if (!allowed(user)) { tell(user, 'Dieser Befehl ist nur für Channelmoderatoren verfügbar.'); return null; }
    if (season.active()) { tell(user, 'Es läuft bereits ' + (season.active().name || ('Saison ' + season.active().number)) + '.'); return null; }
    if (!user.canShowAppViewMode(AppViewMode.Popup)) { tell(user, 'Der Saison-Dialog kann gerade nicht geöffnet werden.'); return null; }
    close(user);
    file = HOG.core.htmlFile('season-setup.html', { version: HOG.version, nick: user.getNick(), colours: HOG.core.getChannelColours(), games: catalog.list() });
    view = AppContent.popupContent(file, 480, 520); HOG.core.viewSessions.disableLoading(view); view.setResponsive(true); sessions[id(user)] = user.sendAppContent(view); return sessions[id(user)];
  }
  function onEventReceived(user, type, data, session) {
    var games, created;
    if (type !== 'hog:season:start' && type !== 'hog:season:close') { return false; }
    if (!allowed(user)) { tell(user, 'Dieser Befehl ist nur für Channelmoderatoren verfügbar.'); return true; }
    if (type === 'hog:season:close') { close(user); return true; }
    if (!sessions[id(user)] || (session && sessions[id(user)] !== session)) { return true; }
    if (season.active()) { tell(user, 'Es läuft bereits eine Saison.'); close(user); return true; }
    games = configuredGames(data);
    if (!games.length) { tell(user, 'Bitte wähle mindestens ein Spiel für die Saison aus.'); return true; }
    created = season.start(user, { name: data && data.name, description: data && data.description, games: games });
    if (created) { close(user); }
    return true;
  }
  return { open: open, onEventReceived: onEventReceived };
};
