// Öffnet Knuddelmühle im responsiven Hall-of-Games-Popup.
HOG.ui.createKnuddelmuehleOverlay = function (settings) {
  var GAME_WIDTH = 760, GAME_HEIGHT = 800;
  function data(user) { return { version: HOG.version, nick: user.getNick(), colours: HOG.core.getChannelColours(), sound: !settings || settings.get(user).sound !== false }; }
  return HOG.ui.createGamePopup({
    gameId: 'knuddelmuehle', stateType: 'hog:muehle:state', file: 'games/knuddelmuehle/index.html', data: data,
    size: function (user, playerCount) { return { width: GAME_WIDTH, height: GAME_HEIGHT }; }
  });
};
