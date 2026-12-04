// Gemeinsame Besitz- und Matchzuordnung für die vier Pool-Ansichten.
HOG.ui.createPoolOverlay = function (settings, config) {
  config = config || {};
  var gameId = config.gameId || 'billiard';
  function pageData(user) { return { version: HOG.version, nick: user.getNick(), colours: HOG.core.getChannelColours(), sound: !settings || settings.get(user).sound !== false }; }
  var popup = HOG.ui.createGamePopup({ gameId: gameId, registryId: 'billiard', stateType: config.stateType || 'hog:8ball:state', closeType: 'hog:close-' + gameId, file: config.pagePath || 'games/billiard/index.html', data: pageData, size: function () { return { width: 900, height: 600 }; } });
  return { openTable: popup.openGame, openTableForUser: popup.openGameForUser, close: popup.close };
};
