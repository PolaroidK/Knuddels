// Öffnet die nur für AppManager bestimmte Redaktion der öffentlichen Channeltexte.
HOG.ui.createResultAnnouncementOverlay = function (results, greeting) {
  var sessions = {};
  function id(user) { return String(user.getUserId()); }
  function allowed(user) { return !!(user && user.isAppManager && user.isAppManager()); }
  function tell(user, text) {
    var bot = KnuddelsServer.getDefaultBotUser ? KnuddelsServer.getDefaultBotUser() : null;
    if (bot && bot.sendPrivateMessage) { bot.sendPrivateMessage(text, [user]); }
  }
  function payload(message) { return { version: HOG.version, templates: results.templates(), previews: results.preview(), greetings: greeting.templates(), message: message || '' }; }
  function send(user, session, message) { if (session && session.sendEvent) { session.sendEvent('hog:result-announcements:state', payload(message)); return true; } return false; }
  function open(user) {
    var file, view, session;
    if (!allowed(user)) { if (user) { tell(user, 'Dieser Befehl ist nur für AppManager verfügbar.'); } return null; }
    if (!user.canShowAppViewMode || !user.canShowAppViewMode(AppViewMode.Popup)) { return null; }
    session = sessions[id(user)]; if (session && HOG.core.viewSessions.owns(user, 'result-announcements', session)) { send(user, session); return session; }
    file = HOG.core.htmlFile('result-announcements.html', { version: HOG.version, nick: user.getNick(), colours: HOG.core.getChannelColours(), templates: results.templates(), previews: results.preview(), greetings: greeting.templates(), message: '' });
    session = HOG.core.viewSessions.open(user, { owner: 'result-announcements', mode: AppViewMode.Popup, onClosed: function (closedUser, entry) { if (sessions[id(closedUser)] === entry.session) { delete sessions[id(closedUser)]; } }, create: function () { view = AppContent.popupContent(file, 640, 700); view.setResponsive(true); return view; } });
    if (session) { sessions[id(user)] = session; } return session;
  }
  function save(user, data, session) {
    var result;
    if (!allowed(user)) { if (user) { tell(user, 'Dieser Befehl ist nur für AppManager verfügbar.'); } return false; }
    if (!HOG.core.viewSessions.owns(user, 'result-announcements', session || sessions[id(user)])) { return false; }
    result = data && data.kind === 'greeting' ? greeting.saveTemplates(data.templates) : results.saveTemplates(data && data.templates);
    send(user, session || sessions[id(user)], result.error || (data && data.kind === 'greeting' ? 'Die Begrüßungstexte wurden gespeichert.' : 'Die drei Gewinnmeldungen wurden gespeichert.')); return !result.error;
  }
  return { open: open, allowed: allowed, save: save };
};
