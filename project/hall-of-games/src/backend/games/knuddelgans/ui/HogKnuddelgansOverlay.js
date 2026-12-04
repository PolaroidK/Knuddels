// Öffnet die eigene responsive Spielansicht über den zentralen HTMLFile-Wrapper.
HOG.ui.createKnuddelgansOverlay = function (settings) {
  function data(user) { return { version: HOG.version, nick: user.getNick(), colours: HOG.core.getChannelColours(), sound: !settings || settings.get(user).sound !== false }; }
  return HOG.ui.createGamePopup({
    gameId: 'knuddelgans', stateType: 'hog:gans:state', file: 'games/knuddelgans/index.html', data: data,
    size: function (user, playerCount) { return { width: 930, height: 860 }; }
  });
};
