// Öffnet Mau-Mau als responsives Spiel-Popup.
HOG.ui.createMauMauOverlay = function (settings) {
  function data(user) { return { version: HOG.version, nick: user.getNick(), colours: HOG.core.getChannelColours(), sound: !settings || settings.get(user).sound !== false }; }
  return HOG.ui.createGamePopup({
    gameId: 'mau-mau', stateType: 'hog:mau-mau:state', file: 'games/mau-mau/index.html', data: data,
    size: function (user, playerCount) { return { width: 900, height: 800 }; }
  });
};
