// Öffnet die versionierte Schachansicht in einer responsiven Popup-Sitzung.
HOG.ui.createSchachOverlay = function (settings) {
  function data(user) { var current = settings && settings.get ? settings.get(user) : {}; return { version: HOG.core.assetRevisionFor('games/schach/index.html'), sound: !!current.sound, channelColor: HOG.core.channelColour && HOG.core.channelColour() }; }
  return HOG.ui.createGamePopup({
    gameId: 'schach', stateType: 'hog:chess:state', file: 'games/schach/index.html', data: data,
    size: function (user, playerCount) { return { width: 1000, height: 920 }; }
  });
};
