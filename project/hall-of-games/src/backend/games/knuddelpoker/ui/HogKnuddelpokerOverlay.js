// Öffnet Knuddelpoker als eigenständiges, responsives Mehrspieler-Popup.
HOG.ui.createKnuddelpokerOverlay = function (settings) {
  function data(user) { return { version: HOG.version, nick: user.getNick(), colours: HOG.core.getChannelColours(), sound: !settings || settings.get(user).sound !== false }; }
  return HOG.ui.createGamePopup({
    gameId: 'knuddelpoker', stateType: 'hog:knuddelpoker:state', file: 'games/knuddelpoker/index.html', data: data,
    size: function (user, playerCount) { var large = playerCount >= 3; return { width: 1000, height: large ? 900 : 840 }; }
  });
};
