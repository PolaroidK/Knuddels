// Gemeinsamer Öffnungsvertrag; Spielpakete liefern Startdaten und Abmessungen.
HOG.ui.createGamePopup = function (config) {
  var views = HOG.core.viewSessions, owner = 'game:' + config.gameId, lobbyId = config.registryId || config.gameId;
  views.registerGame(config.gameId, config.stateType, config.registryId, config.closeType);
  function details(value, playerCount) { return value && typeof value === 'object' ? value : { playerCount: playerCount || value }; }
  function open(user, previous, input, playerCount) {
    var options = details(input, playerCount);
    if (!user || !options.matchId) { return null; }
    return views.open(user, {
      owner: owner, matchId: options.matchId, mode: AppViewMode.Popup,
      replaceOwners: ['panel:' + lobbyId], previous: previous, previousOwner: 'lobby:' + lobbyId,
      create: function () {
        var size = config.size(user, options.playerCount), data = config.data(user), guides = HOG.core.gameGuides || {}, guide = guides[config.gameId] || guides[lobbyId], content;
        if (guide) { data.rules = guide; }
        content = AppContent.popupContent(HOG.core.htmlFile(config.file, data), size.width, size.height);
        content.setResponsive(config.responsive !== false); return content;
      }
    });
  }
  function openForUser(user, input, playerCount) { return open(user, null, input, playerCount); }
  return {
    openGame: function (session, input) { return session && session.getUser ? open(session.getUser(), session, input) : null; },
    openGameForUser: openForUser, openForUser: openForUser,
    close: function (user, session) { return views.close(user, owner, session); }
  };
};
