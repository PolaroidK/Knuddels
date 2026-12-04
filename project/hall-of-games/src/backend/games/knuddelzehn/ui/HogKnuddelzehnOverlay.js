// Öffnet Knuddelzehn als eigenständiges, responsives Mehrspieler-Popup.
HOG.ui.createKnuddelzehnOverlay = function (settings) {
  function data(user) { return { version: HOG.version, nick: user.getNick(), colours: HOG.core.getChannelColours(), sound: !settings || settings.get(user).sound !== false }; }
  return HOG.ui.createGamePopup({
    gameId: 'knuddelzehn', stateType: 'hog:knuddelzehn:state', file: 'games/knuddelzehn/index.html', data: data,
    size: function (user, playerCount) { var large = playerCount >= 3; return { width: 1000, height: large ? 840 : 780 }; }
  });
};
