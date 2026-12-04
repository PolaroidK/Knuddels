// Ordnet aktive Ansichten fachlich zu; Dateinamen sind keine Sitzungsidentität.
(function () {
  var views = {}, games = {}, stateTypes = {}, parents = {}, closeOwners = {};
  function disableLoading(content) {
    // Native Knuddels-Ladeansicht vor dem Öffnen oder Ersetzen abschalten.
    // https://developer.knuddels.de/docs/classes/LoadConfiguration.html#method_setEnabled
    content.getLoadConfiguration().setEnabled(false);
  }
  function userId(user) { return String(user.getUserId()); }
  function slot(user, mode) { return userId(user) + '|' + mode; }
  function actual(user, mode) { return user.getAppContentSession(mode); }
  function sessionMode(session) {
    var content;
    if (!session) { return null; }
    if (session.getAppViewMode) { return session.getAppViewMode(); }
    content = session.getAppContent && session.getAppContent();
    return content && content.getAppViewMode ? content.getAppViewMode() : null;
  }
  function same(entry, session) {
    var opened, expected;
    if (!session) { return false; }
    if (entry.session === session) { return true; }
    if (!entry.session || !session.getAppContent || session.getAppContent() !== entry.content || !session.getOpenTimestamp || !entry.session.getOpenTimestamp) { return false; }
    opened = session.getOpenTimestamp(); expected = entry.session.getOpenTimestamp();
    return !!(opened && expected && opened.getTime && expected.getTime && opened.getTime() === expected.getTime());
  }
  function current(user, mode) {
    var key = slot(user, mode), entry = views[key];
    if (entry && (entry.closed || !same(entry, actual(user, mode)))) { delete views[key]; return null; }
    return entry || null;
  }
  function tell(user) { if (user.sendPrivateMessage) { user.sendPrivateMessage('Bitte schließe zuerst deine andere geöffnete Spiel- oder Hilfsansicht.'); } }
  function owns(user, owner, session, matchId) {
    var mode = sessionMode(session), entry = mode && current(user, mode);
    return !!(entry && same(entry, session) && entry.owner === owner && (matchId === undefined || entry.matchId === String(matchId)));
  }
  function close(user, owner, expected) {
    var mode, entry, removed = null;
    Object.keys(views).some(function (key) {
      entry = views[key]; mode = entry.mode;
      if (entry.userId !== userId(user) || entry.owner !== owner || expected && !same(entry, expected) || current(user, mode) !== entry) { return false; }
      delete views[key];
      try { entry.session.remove(); removed = entry.session; } catch (error) { if (same(entry, actual(user, mode))) { views[key] = entry; } }
      return true;
    });
    return removed;
  }
  function open(user, options) {
    var key, previous, active, content, entry, session;
    if (!user || !user.canShowAppViewMode(options.mode)) { return null; }
    key = slot(user, options.mode); previous = current(user, options.mode); active = actual(user, options.mode);
    if (active && (!previous || previous.owner !== options.owner && !(options.replaceOwners || []).some(function (owner) { return previous.owner === owner; }) && !(options.replaceLobby && previous.owner.indexOf('lobby:') === 0))) { tell(user); return null; }
    if (previous && previous.owner === options.owner && previous.matchId === String(options.matchId || '') && !options.refresh) { return previous.session; }
    try { content = options.create(); if (content) { disableLoading(content); } } catch (error) { return null; }
    if (!content || !user.canSendAppContent(content)) { return null; }
    entry = { userId: userId(user), owner: options.owner, matchId: String(options.matchId || ''), mode: options.mode, content: content, session: null, closed: false };
    function closed(closedUser, closedContent, replacing) {
      entry.closed = true;
      if (views[key] !== entry) { return; }
      delete views[key];
      if (options.onClosed) { options.onClosed(user, entry, replacing); }
    }
    // Beim Ersetzen kann der alte Close-Listener synchron eintreffen.
    views[key] = entry;
    try { session = user.sendAppContent(content); } catch (error) { session = null; }
    if (!session || entry.closed) {
      if (views[key] === entry) { if (previous && !previous.closed && same(previous, actual(user, options.mode))) { views[key] = previous; } else { delete views[key]; } }
      return null;
    }
    entry.session = session;
    content.addCloseListener(closed);
    // Erst nach bestätigtem Öffnen die eigene alte Sitzung entfernen, falls sie noch aktiv ist.
    if (previous && !same(entry, actual(user, options.mode)) && same(previous, actual(user, options.mode)) && user.getAppContentSessions && user.getAppContentSessions(options.mode).some(function (candidate) { return same(entry, candidate); })) {
      try { previous.session.remove(); } catch (error) {}
    }
    if (!same(entry, actual(user, options.mode))) {
      try { session.remove(); } catch (error) {}
      if (previous && !previous.closed && same(previous, actual(user, options.mode))) { views[key] = previous; } else if (views[key] === entry) { delete views[key]; }
      return null;
    }
    if (options.previous && options.previousOwner) { close(user, options.previousOwner, options.previous); }
    return session;
  }
  function notify(user, type, data) {
    var delivered = 0;
    Object.keys(views).forEach(function (key) {
      var entry = views[key];
      if (entry.userId !== userId(user) || current(user, entry.mode) !== entry) { return; }
      try { if (HOG.core.sendSessionEvent(entry.session, type, data)) { delivered += 1; } } catch (error) {}
    });
    return delivered;
  }
  function canOpenGame(user, gameId) {
    var active = actual(user, AppViewMode.Popup), entry = current(user, AppViewMode.Popup);
    if (!active || entry && (entry.owner === 'game:' + gameId || entry.owner.indexOf('game:') === 0 && parents[entry.owner.slice(5)] === gameId || entry.owner === 'panel:' + gameId)) { return true; }
    tell(user); return false;
  }
  function acceptsState(user, type, session, matchId) {
    var gameId = stateTypes[type], entry;
    if (!gameId) { return true; }
    if (!owns(user, 'game:' + gameId, session)) { return false; }
    entry = current(user, sessionMode(session));
    if (entry.transition && matchId !== undefined) { entry.matchId = String(matchId); }
    return matchId !== undefined && entry.matchId === String(matchId);
  }
  function ownerForGame(user, gameId, session, type) {
    var mode = sessionMode(session), entry = mode && current(user, mode), id, stateType, routed;
    if (!entry || !same(entry, session) || entry.owner.indexOf('game:') !== 0) { return null; }
    id = entry.owner.slice(5);
    if (parents[id] !== gameId) { return null; }
    if (type) {
      stateType = Object.keys(stateTypes).filter(function (name) { return type.indexOf(name.slice(0, -5)) === 0; })[0];
      routed = closeOwners[type] || stateType && stateTypes[stateType];
      if (routed && routed !== id) { return null; }
    }
    return entry.owner;
  }
  HOG.core.viewSessions = {
    open: open, close: close, notify: notify, owns: owns, current: current, canOpenGame: canOpenGame, disableLoading: disableLoading,
    registerGame: function (id, stateType, registryId, closeType) { parents[id] = registryId || id; games[registryId || id] = true; games[id] = true; stateTypes[stateType] = id; if (closeType) { closeOwners[closeType] = id; } },
    manages: function (id) { return !!games[id]; },
    gameForState: function (type) { return stateTypes[type] || null; },
    acceptsState: acceptsState, ownerForGame: ownerForGame,
    run: function (user, owner, session, replay, work) {
      var entry = current(user, sessionMode(session));
      if (!owns(user, owner, session)) { return false; }
      entry.transition = !!replay;
      try { return work(); } finally { entry.transition = false; }
    },
    forget: function (user) { var id = userId(user); Object.keys(views).forEach(function (key) { if (views[key].userId === id) { delete views[key]; } }); }
  };
}());
