// Öffnet die Spielansicht ausschließlich über den zentralen HTMLFile-Wrapper.
HOG.ui.createKnuddelrennenOverlay = function (settings) {
  function data(user) { return { version: HOG.version, nick: user.getNick(), colours: HOG.core.getChannelColours(), sound: !settings || settings.get(user).sound !== false }; }
  return HOG.ui.createGamePopup({
    gameId: 'knuddelrennen', stateType: 'hog:rennen:state', file: 'games/knuddelrennen/index.html', data: data,
    size: function (user, playerCount) { return { width: 1000, height: 820 }; }
  });
};
