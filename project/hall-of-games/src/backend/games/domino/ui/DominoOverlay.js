HOG.ui.createDominoOverlay=function (settings) {
  return HOG.ui.createGamePopup({gameId:'domino',stateType:'hog:domino:state',file:'games/domino/index.html',
    data:function (user) { return {nick:user.getNick(),colours:HOG.core.getChannelColours(),sound:!settings || settings.get(user).sound!==false}; },
    size:function () { return {width:1000,height:740}; }});
};
