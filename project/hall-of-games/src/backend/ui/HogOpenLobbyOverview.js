// Zeigt öffentliche Partien und die für diese Person freigegebenen Einladungen.
HOG.ui.createOpenLobbyOverview = function (registry, header) {
  var sessions = {}, users = {};
  function id(user) { return String(user.getUserId()); }
  function payload(user) { return { lobbies: registry.openLobbies(user) }; }
  function send(user, session, message) {
    var data = payload(user); if (message) { data.message = message; }
    try { if (session && session.sendEvent && JSON.stringify(data).length <= 9000) { session.sendEvent('hog:open-lobbies:state', data); return true; } } catch (error) {}
    return false;
  }
  function sendCount(user, session) {
    var data = { count: registry.openLobbies(user).length };
    try { if (header.isHubSession(session) && session.sendEvent) { session.sendEvent('hog:open-lobbies:count', data); return true; } } catch (error) {}
    return false;
  }
  function isOverviewSession(session) {
    return !!(session && session.getUser && HOG.core.viewSessions.owns(session.getUser(), 'open-lobbies', session));
  }
  function close(user, expected) {
    HOG.core.viewSessions.close(user, 'open-lobbies', expected);
    if (!expected || sessions[id(user)] === expected) { delete sessions[id(user)]; delete users[id(user)]; }
  }
  function open(user) {
    var session = HOG.core.viewSessions.open(user, { owner: 'open-lobbies', mode: AppViewMode.Overlay, replaceLobby: true, replaceOwners: ['menu'], onClosed: function (closedUser, entry) { close(closedUser, entry.session); }, create: function () {
      var file = HOG.core.htmlFile('open-lobbies.html', { version: HOG.version, nick: user.getNick(), colours: HOG.core.getChannelColours() }), view = AppContent.overlayContent(file, 580, 430);
      view.setResponsive(true); return view;
    } });
    if (session) { sessions[id(user)] = session; users[id(user)] = user; send(user, session); }
    return session;
  }
  function refresh() {
    HOG.core.publishSessionState(Object.keys(sessions).map(function (userId) { return { id: userId }; }), [sessions, users], 'hog:open-lobbies:state', function (entry) { return payload(users[entry.id]); });
    HOG.core.showHeaderForPresentUsers(function (user) { return sendCount(user, user.getAppContentSession(AppViewMode.Headerbar)); });
  }
  function onEventReceived(user, type, data, session) {
    var result;
    if (type === 'hog:open-lobbies:open') { open(user); return true; }
    if (type === 'hog:open-lobbies:ready') { if (isOverviewSession(session)) { send(user, session); } else { sendCount(user, session); } return true; }
    if (session && !isOverviewSession(session)) { return false; }
    if (session && isOverviewSession(session)) { sessions[id(user)] = session; users[id(user)] = user; }
    if (type === 'hog:open-lobbies:close') { close(user, session); return true; }
    if (type !== 'hog:open-lobbies:join') { return true; }
    result = registry.joinLobby(user, data && data.gameId, data && data.id);
    if (!result || result.error) { send(user, sessions[id(user)] || session, result && result.error || 'Diese Partie ist nicht mehr verfügbar.'); }
    else { delete sessions[id(user)]; delete users[id(user)]; }
    return true;
  }
  return { open: open, refresh: refresh, onEventReceived: onEventReceived };
};
