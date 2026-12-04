// Öffnet Knuddelversi als eigenständiges, responsives Spiel-Popup.
HOG.ui.createReversiOverlay = function (settings) {
  var GAME_WIDTH = 900, GAME_HEIGHT = 760;
  function data(user) { return { version: HOG.version, nick: user.getNick(), colours: HOG.core.getChannelColours(), sound: !settings || settings.get(user).sound !== false }; }
  return HOG.ui.createGamePopup({
    gameId: 'reversi', stateType: 'hog:reversi:state', file: 'games/reversi/index.html', data: data,
    size: function (user, playerCount) { return { width: GAME_WIDTH, height: GAME_HEIGHT }; }
  });
};
