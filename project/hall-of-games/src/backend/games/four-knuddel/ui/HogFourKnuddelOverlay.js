// Öffnet das 4-Knuddel-Spielfeld erst nach dem Start aus der gemeinsamen Lobby.
HOG.ui.createFourKnuddelOverlay = function (settings) {
  var GAME_WIDTH = 860, GAME_HEIGHT = 650;
  function data(user) { return { version: HOG.version, nick: user.getNick(), colours: HOG.core.getChannelColours(), sound: !settings || settings.get(user).sound !== false }; }
  return HOG.ui.createGamePopup({
    gameId: 'four-knuddel', stateType: 'hog:four:state', file: 'games/four-knuddel/index.html', data: data,
    size: function (user, playerCount) { return { width: GAME_WIDTH, height: GAME_HEIGHT }; }
  });
};
