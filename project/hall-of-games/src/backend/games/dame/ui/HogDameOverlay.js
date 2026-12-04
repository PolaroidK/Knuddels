// Öffnet Knuddel-Dame als responsives Popup, ohne Spiellogik zu enthalten.
HOG.ui.createDameOverlay = function (settings) {
  function data(user) { return { version: HOG.version, nick: user.getNick(), colours: HOG.core.getChannelColours(), sound: !settings || settings.get(user).sound !== false }; }
  return HOG.ui.createGamePopup({
    gameId: 'dame', stateType: 'hog:dame:state', file: 'games/dame/index.html', data: data,
    size: function (user, playerCount) { var clientType = user.getClientType(), height = clientType === ClientType.Android ? 915 : clientType === ClientType.IOS ? 844 : 820; return { width: 880, height: height }; }
  });
};
