// Baut die eigenständigen Ranglisten- und Hilfe-Popups einer Spiellobby.
HOG.core.createLobbyPanelContent = function (config, prefix, ranking) {
  return function (user, panel) {
    var details = panel === 'ranking' ? { title: 'Rangliste', ranking: ranking() } : { title: config.title + ' · Spielanleitung', help: HOG.core.lobbyHelp((HOG.core.gameGuides || {})[config.gameId] || config.help) }, view = AppContent.popupContent(HOG.core.htmlFile('lobby-panel.html', { version: HOG.version, nick: user.getNick(), colours: HOG.core.getChannelColours(), panel: details, eventPrefix: prefix }), 480, 520);
    view.setResponsive(true); return view;
  };
};
