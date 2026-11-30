// Öffnet das Spielbrett in einer responsiven Popup-Ansicht.
HOG.ui.createKnuddelpfadeOverlay = function (settings) {
  function data(user) { return { version: HOG.version, nick: user.getNick(), colours: HOG.core.getChannelColours(), sound: !settings || settings.get(user).sound !== false }; }
  return HOG.ui.createGamePopup({
    gameId: 'knuddelpfade', stateType: 'hog:paths:state', file: 'games/knuddelpfade/index.html', data: data,
    size: function (user, playerCount) { return { width: 820, height: 820 }; }
  });
};
