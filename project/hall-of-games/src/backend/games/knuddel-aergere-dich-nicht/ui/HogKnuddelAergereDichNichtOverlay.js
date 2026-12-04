// Öffnet das Spiel als responsives Popup.
HOG.ui.createKnuddelAergereDichNichtOverlay = function (settings) {
  function data(user) { return { version: HOG.version, nick: user.getNick(), colours: HOG.core.getChannelColours(), sound: !settings || settings.get(user).sound !== false }; }
  return HOG.ui.createGamePopup({
    gameId: 'knuddel-aergere-dich-nicht', stateType: 'hog:aergere:state', file: 'games/knuddel-aergere-dich-nicht/index.html', data: data,
    size: function (user, playerCount) { return { width: 900, height: 820 }; }
  });
};
