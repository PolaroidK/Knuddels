// Öffnet Knuddelleiter als responsive Spielansicht.
HOG.ui.createKnuddelleiterOverlay = function (settings) {
  function data(user) { return { version: HOG.version, nick: user.getNick(), colours: HOG.core.getChannelColours(), sound: !settings || settings.get(user).sound !== false, rules: HOG.core.gameGuides && HOG.core.gameGuides.knuddelleiter }; }
  return HOG.ui.createGamePopup({
    gameId: 'knuddelleiter', stateType: 'hog:leiter:state', file: 'games/knuddelleiter/index.html', data: data,
    size: function (user, playerCount) { return { width: 930, height: 860 }; }
  });
};
