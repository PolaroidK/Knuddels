// Öffnet Knack als responsives Spiel-Popup.
HOG.ui.createKnackOverlay = function (settings) {
  function data(user) { return { version: HOG.version, nick: user.getNick(), colours: HOG.core.getChannelColours(), sound: !settings || settings.get(user).sound !== false }; }
  return HOG.ui.createGamePopup({
    gameId: 'knack', stateType: 'hog:knack:state', file: 'games/knack/index.html', data: data,
    size: function (user, playerCount) { return { width: 860, height: 780 }; }
  });
};
