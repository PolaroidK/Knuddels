// Die Headerbar bleibt groß genug für Banner und Katalog, ohne die WebView nachträglich zu skalieren.
HOG.ui.createGamesHeader = function (catalog, favorites, onUnavailable) {
  var HEADER_HEIGHT = 160, CATALOG_HEIGHT = 240, EXPANDED_HEIGHT = 480;
  function initialCatalog(user) {
    var snapshot = { games: catalog.list(), favourites: favorites.list(user) };
    return JSON.stringify(snapshot).length <= 8500 ? snapshot : null;
  }
  function pageData(user, hub, view) { return { version: HOG.version, colours: HOG.core.getChannelColours(), headerHeights: { home: HEADER_HEIGHT, catalog: CATALOG_HEIGHT, expanded: EXPANDED_HEIGHT }, catalog: initialCatalog(user), catalogOpen: hub === true, catalogView: view === 'favourites' ? 'favourites' : 'all' }; }
  function content(user, hub, view) {
    var file = HOG.core.htmlFile('games-hub.html', pageData(user, hub, view));
    var value = AppContent.headerbarContent(file, HEADER_HEIGHT);
    HOG.core.viewSessions.disableLoading(value);
    value.setResponsive(true);
    return value;
  }
  function isHubSession(session) {
    var current = session && session.getAppContent && session.getAppContent(), file = current && current.getHTMLFile && current.getHTMLFile();
    return !!(file && file.getAssetPath && file.getAssetPath() === HOG.core.assetPath('games-hub.html'));
  }
  function attempt(user, hub, view) {
    var current, next, session;
    if (!user.canShowAppViewMode(AppViewMode.Headerbar)) { return null; }
    current = user.getAppContentSession(AppViewMode.Headerbar);
    if (current && !isHubSession(current)) { return null; }
    next = content(user, hub, view);
    if (!user.canSendAppContent(next)) { return null; }
    if (current && current.getAppContent) { current.getAppContent().replaceWithAppContent(next); session = current; }
    else { session = user.sendAppContent(next); }
    return session;
  }
  function show(user, hub, view) {
    var session = null;
    try { session = attempt(user, hub, view); } catch (error) {}
    if (!session && hub && onUnavailable) { onUnavailable(user); }
    return session || null;
  }
  function sendCatalog(user, session, requestId) {
    var payload = { games: catalog.list(), favourites: favorites.list(user), colours: HOG.core.getChannelColours() };
    if (requestId) { payload.requestId = String(requestId).slice(0, 80); }
    if (!session || !session.sendEvent || JSON.stringify(payload).length > 9000) { return false; }
    session.sendEvent('hog:games:catalog', payload);
    return true;
  }
  function switchView(session, view) { if (!session || !session.sendEvent) { return false; } session.sendEvent('hog:games:view', { view: view === 'favourites' ? 'favourites' : 'all' }); return true; }
  function keepAlive(user, session, data) {
    var requestId = data && data.requestId, current, present = false;
    if (typeof requestId !== 'string' || requestId.length > 40 || !/^header-[0-9]+$/.test(requestId)) { return false; }
    try {
      current = user.getAppContentSession(AppViewMode.Headerbar);
      present = user.isOnlineInChannel() && isHubSession(session) && isHubSession(current) && session.getAppViewMode() === AppViewMode.Headerbar &&
        (current === session || current.getAppContent() === session.getAppContent() && current.getOpenTimestamp().getTime() === session.getOpenTimestamp().getTime());
      return HOG.core.sendSessionEvent(session, 'hog:channel:presence', { requestId: requestId, present: !!present }, 256);
    } catch (error) { return false; }
  }
  return { showTab: function (user) { return show(user, false, 'all'); }, showHub: function (user, view) { return show(user, true, view); }, isHubSession: isHubSession, switchView: switchView, sendCatalog: sendCatalog, keepAlive: keepAlive };
};
