// Öffnet nur die zugeordnete Spiel-Lobby und ihre eigenen Hilfsfenster.
HOG.core.createLobbyOverlay = function (config, tools, prefix, ranking) {
  var views = HOG.core.viewSessions, owner = 'lobby:' + config.gameId, panelOwner = 'panel:' + config.gameId;
  function content(user) { var view = AppContent.overlayContent(HOG.core.htmlFile('lobby.html', { version: HOG.version, nick: user.getNick(), colours: HOG.core.getChannelColours(), lobby: HOG.core.lobbyConfig(config, user, tools) }), 620, 430); view.setResponsive(true); return view; }
  var panelContent = HOG.core.createLobbyPanelContent(config, prefix, ranking);
  function closePanel(user, session) { return views.close(user, panelOwner, session); }
  function openPanel(user, panel) {
    if (panel !== 'ranking' && panel !== 'help') { return null; }
    return views.open(user, { owner: panelOwner, matchId: panel, mode: AppViewMode.Popup, create: function () { return panelContent(user, panel); } });
  }
  function isLobbySession(session) { return !!(session && session.getUser && views.owns(session.getUser(), owner, session)); }
  function open(user) { return views.open(user, { owner: owner, mode: AppViewMode.Overlay, replaceLobby: true, replaceOwners: ['menu', 'open-lobbies'], create: function () { return content(user); } }); }
  function openForJoin(user) {
    var session;
    if (!views.canOpenGame(user, config.gameId)) { return { error: 'Bitte schließe zuerst deine andere geöffnete Spiel- oder Hilfsansicht.' }; }
    session = open(user);
    return session ? { session: session } : { error: 'Dein Client kann diese Lobby nicht öffnen.' };
  }
  return { open: open, openForJoin: openForJoin, close: function (user, session) { return views.close(user, owner, session); }, closePanel: closePanel, openPanel: openPanel, isLobbySession: isLobbySession };
};
