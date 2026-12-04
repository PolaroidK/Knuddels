// Kleine Startdaten und ein Desktopfenster, dessen Aktionen auch bei 768 px Höhe erreichbar sind.
HOG.ui.createMeisterOverlay = function (settings) {
  return HOG.ui.createGamePopup({gameId:'knuddelmeister',stateType:'hog:meister:state',file:'games/knuddelmeister/index.html',
    data:function (user) { return {nick:user.getNick(),colours:HOG.core.getChannelColours(),sound:!settings || settings.get(user).sound!==false}; },
    size:function () { return {width:1000,height:710}; }
  });
};
