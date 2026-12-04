// Öffnet Knuddelkreuz im responsiven Spiel-Popup.
HOG.ui.createKnuddelkreuzOverlay = function (settings) {
  var GAME_WIDTH = 820, GAME_HEIGHT = 640;
  function data(user) { return { version: HOG.version, nick: user.getNick(), colours: HOG.core.getChannelColours(), sound: !settings || settings.get(user).sound !== false }; }
  return HOG.ui.createGamePopup({
    gameId: 'knuddelkreuz', stateType: 'hog:cross:state', file: 'games/knuddelkreuz/index.html', data: data, responsive: true,
    size: function (user, playerCount) { return { width: GAME_WIDTH, height: GAME_HEIGHT }; }
  });
};
