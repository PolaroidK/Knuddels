// Öffnet Knuno als responsives Hall-of-Games-Popup.
HOG.ui.createKnunoOverlay = function (settings) {
  function data(user) { return { version: HOG.version, nick: user.getNick(), colours: HOG.core.getChannelColours(), sound: !settings || settings.get(user).sound !== false }; }
  return HOG.ui.createGamePopup({
    gameId: 'knuno', stateType: 'hog:knuno:state', file: 'games/knuno/index.html', data: data,
    size: function (user, playerCount) { return { width: 780, height: 740 }; }
  });
};
