// Öffnet Knuddelmory als großes, scharf lesbares Spiel-Popup.
HOG.ui.createKnuddelmoryOverlay = function (settings) {
  var GAME_WIDTH = 900, GAME_HEIGHT = 740;
  function data(user) { return { version: HOG.version, nick: user.getNick(), colours: HOG.core.getChannelColours(), sound: !settings || settings.get(user).sound !== false }; }
  return HOG.ui.createGamePopup({
    gameId: 'knuddelmory', stateType: 'hog:memory:state', file: 'games/knuddelmory/index.html', data: data,
    size: function (user, playerCount) { return { width: GAME_WIDTH, height: GAME_HEIGHT }; }
  });
};
