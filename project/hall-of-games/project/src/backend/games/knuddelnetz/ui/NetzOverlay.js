HOG.ui.createNetzOverlay=function (settings) {
  return HOG.ui.createGamePopup({gameId:'knuddelnetz',stateType:'hog:netz:state',file:'games/knuddelnetz/index.html',
    data:function (user) { return {nick:user.getNick(),colours:HOG.core.getChannelColours(),sound:!settings || settings.get(user).sound!==false}; },
    size:function () { return {width:1000,height:740}; }});
};
