// Öffnet Halma als responsives, cache-versioniertes Spiel-Popup.
HOG.ui.createHalmaOverlay = function (settings) {
  function data(user) { return { version: HOG.version, nick: user.getNick(), colours: HOG.core.getChannelColours(), sound: !settings || settings.get(user).sound !== false }; }
  return HOG.ui.createGamePopup({
    gameId: 'halma', stateType: 'hog:halma:state', file: 'games/halma/index.html', data: data,
    size: function (user, playerCount) { return { width: 920, height: 840 }; }
  });
};
