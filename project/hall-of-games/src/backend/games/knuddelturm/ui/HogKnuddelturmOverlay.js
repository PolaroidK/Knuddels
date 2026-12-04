// Öffnet Knuddelturm als breite, responsive 3D-Spielbühne.
HOG.ui.createKnuddelturmOverlay = function (settings) {
  var WIDTH = 980, HEIGHT = 820;
  function data(user) { return { version: HOG.version, nick: user.getNick(), colours: HOG.core.getChannelColours(), sound: !settings || settings.get(user).sound !== false }; }
  return HOG.ui.createGamePopup({
    gameId: 'knuddelturm', stateType: 'hog:tower:state', file: 'games/knuddelturm/index.html', data: data,
    size: function (user, playerCount) { return { width: WIDTH, height: HEIGHT }; }
  });
};
