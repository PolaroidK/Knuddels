// Öffnet Knuddelcode als eigenständiges Einzelspiel-Popup.
HOG.ui.createKnuddelcodeOverlay = function (settings) {
  var GAME_WIDTH = 700, GAME_HEIGHT = 780;
  function data(user) { return { version: HOG.version, nick: user.getNick(), colours: HOG.core.getChannelColours(), sound: !settings || settings.get(user).sound !== false }; }
  return HOG.ui.createGamePopup({
    gameId: 'knuddelcode', stateType: 'hog:code:state', file: 'games/knuddelcode/index.html', data: data,
    size: function (user, playerCount) { return { width: GAME_WIDTH, height: GAME_HEIGHT }; }
  });
};
