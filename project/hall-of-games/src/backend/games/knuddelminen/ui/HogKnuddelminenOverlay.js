// Öffnet Knuddelminen als responsives Duell-Popup.
HOG.ui.createKnuddelminenOverlay = function (settings) {
  var GAME_WIDTH = 920, GAME_HEIGHT = 790;
  function data(user) { return { version: HOG.version, nick: user.getNick(), colours: HOG.core.getChannelColours(), sound: !settings || settings.get(user).sound !== false }; }
  return HOG.ui.createGamePopup({
    gameId: 'knuddelminen', stateType: 'hog:knuddelminen:state', file: 'games/knuddelminen/index.html', data: data,
    size: function (user, playerCount) { return { width: GAME_WIDTH, height: GAME_HEIGHT }; }
  });
};
