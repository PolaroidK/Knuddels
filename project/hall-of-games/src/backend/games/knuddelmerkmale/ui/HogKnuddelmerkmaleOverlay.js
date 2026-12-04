// Öffnet das responsive Knuddelmerkmale-Popup.
HOG.ui.createKnuddelmerkmaleOverlay = function (settings) {
  function data(user) { return { version: HOG.version, nick: user.getNick(), colours: HOG.core.getChannelColours(), sound: !settings || settings.get(user).sound !== false }; }
  return HOG.ui.createGamePopup({
    gameId: 'knuddelmerkmale', stateType: 'hog:merkmale:state', file: 'games/knuddelmerkmale/index.html', data: data,
    size: function (user, playerCount) { return { width: 1000, height: 780 }; }
  });
};
