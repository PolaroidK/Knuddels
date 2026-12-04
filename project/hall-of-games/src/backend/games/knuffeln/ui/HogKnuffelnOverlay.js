// Öffnet Knuffeln als eigenständiges, responsives Mehrspieler-Popup.
HOG.ui.createKnuffelnOverlay = function (settings) {
  var GAME_WIDTH = 920, GAME_HEIGHT = 720, MULTIPLAYER_WIDTH = 1000, MULTIPLAYER_HEIGHT = 920;
  function data(user) { return { version: HOG.version, nick: user.getNick(), colours: HOG.core.getChannelColours(), sound: !settings || settings.get(user).sound !== false }; }
  return HOG.ui.createGamePopup({
    gameId: 'knuffeln', stateType: 'hog:knuffeln:state', file: 'games/knuffeln/index.html', data: data,
    size: function (user, playerCount) { var large = playerCount >= 3; return { width: large ? MULTIPLAYER_WIDTH : GAME_WIDTH, height: large ? MULTIPLAYER_HEIGHT : GAME_HEIGHT }; }
  });
};
