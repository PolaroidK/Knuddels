// Öffnet Knuddelkästchen als responsives Spiel-Popup.
HOG.ui.createKnuddelkaestchenOverlay = function (settings) {
  var GAME_WIDTH = 760, GAME_HEIGHT = 800;
  function data(user) { return { version: HOG.version, nick: user.getNick(), colours: HOG.core.getChannelColours(), sound: !settings || settings.get(user).sound !== false }; }
  return HOG.ui.createGamePopup({
    gameId: 'knuddelkaestchen', stateType: 'hog:boxes:state', file: 'games/knuddelkaestchen/index.html', data: data,
    size: function (user, playerCount) { return { width: GAME_WIDTH, height: GAME_HEIGHT }; }
  });
};
