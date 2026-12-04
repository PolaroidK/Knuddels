// Ergänzt vorhandene Lobby-Optionen ohne deren gemeinsame Konfiguration zu verändern.
HOG.core.withAiLevelOption = function (options, when, settings) {
  var configuration = settings || {}, level = HOG.core.aiLevels.option(configuration), result = (options || []).slice(), position = Number(configuration.position);
  if (when) { level.when = when; }
  if (position >= 0 && position <= result.length) { result.splice(position, 0, level); } else { result.push(level); }
  return result;
};

// Liefert den gemeinsamen technischen Lobbyvertrag; Spiele behalten nur ihre Start- und Regelkonfiguration.
HOG.core.createMatchLobbyFacade = function (lobby, events) {
  function active(user) { return events && events.hasGame && events.hasGame(user) ? events : null; }
  return {
    open: function (user) { var current = active(user); return current && current.restore ? current.restore(user) : lobby.open(user); },
    onEventReceived: function (user, type, data, session) { return lobby.onEventReceived(user, type, data, session); },
    onUserLeft: function (user) { return lobby.onUserLeft(user); },
    close: function (user, keepSession) { return lobby.close(user, keepSession); },
    joinFromLink: function (user, openId) { return lobby.joinFromLink(user, openId); },
    getOpenGames: function (user) { return lobby.getOpenGames(user); },
    recordResult: function (winnerId, loserId, draw) { return lobby.recordResult(winnerId, loserId, draw); },
    releasePlayers: function (players) { return lobby.releasePlayers(players); },
    leaderboard: function () { return lobby.leaderboard(); }, statsFor: function (user) { return lobby.statsFor(user); }, playedBy: function (user) { return lobby.playedBy(user); },
    drain: function () { return lobby.drain(); },
    notifyShutdown: function () { return lobby.notifyShutdown(); }
  };
};

// Verbindet für ein Spiel Lobbydaten, Präsenz, Ansichten und Ereignisfluss.
HOG.core.createLobbyFactory = function (dependencies) {
  var tools = dependencies || {};
  function id(user) { return String(user.getUserId()); }
  function userFor(userId) { return tools.userFor ? tools.userFor(userId) : KnuddelsServer.getUser(Number(userId)); }
  return { create: function (config) {
    var DRAINING_MESSAGE = 'Neue Partien sind gerade gesperrt: Die Hall of Games wird nach den laufenden Partien aktualisiert.';
    var prefix = 'hog:lobby:' + config.gameId + ':', games = HOG.core.createLobbyGames(config, tools.now), stats = tools.stats || HOG.core.createGameStats(userFor), sessions = {}, users = {}, presence = HOG.core.createLobbyPresence(tools.presence, config.gameId, userFor, users), state = HOG.core.createLobbyStatePublisher(config, tools, games, stats, sessions, users, prefix), overlay = HOG.core.createLobbyOverlay(config, tools, prefix, state.ranking), timer;
    function expire() { if (games.expire(tools.now ? tools.now() : Date.now())) { presence.sync(games); state.refresh('Ein offenes Spiel ist abgelaufen.'); } }
    function open(user) { state.clearJoin(user); return state.locked() ? null : overlay.open(user); }
    function close(user, keepSession) { var current = user.getAppContentSession(AppViewMode.Overlay), changed; if (current === keepSession && overlay.isLobbySession(current)) { return null; } state.clearJoin(user); presence.clearOwnedLobby(games, user); changed = games.cancel(user); if (changed) { presence.clear(user); } presence.sync(games); overlay.closePanel(user); delete sessions[id(user)]; delete users[id(user)]; if (changed) { state.refresh('Das offene Spiel wurde geschlossen.'); } return overlay.close(user); }
    function complete(user, session, result, showError) {
      if (!result) { return result; }
      if (result.error) { if (showError) { state.tell(user, session, result.error); } return result; }
      if (result.started) { presence.playing(result.started); } else if (result.entry) { presence.lobby(user); }
      if (result.started && config.onStarted) { config.onStarted(result.started, result.started.players.map(function (player) { return sessions[player.id]; })); result.started.players.forEach(function (player) { if (users[player.id]) { overlay.closePanel(users[player.id]); } delete sessions[player.id]; delete users[player.id]; }); }
      state.refresh(result.started ? 'Partie startet.' : result.changed ? 'Offenes Spiel abgebrochen.' : 'Offenes Spiel aktualisiert.'); return result;
    }
    function joinFromLink(user, openId) {
      var target, view, session, userId = id(user);
      if (state.locked()) { return { error: state.lockedMessage() }; }
      expire(); target = games.selection(user, openId);
      if (!target) { return { error: 'Diese Partie ist nicht mehr verfügbar oder nicht für dich freigegeben.' }; }
      view = overlay.openForJoin(user); if (view.error) { return view; } session = view.session;
      sessions[userId] = session; users[userId] = user;
      if (config.playerChoice || target.own || target.players.indexOf(user.getNick()) >= 0) { state.tell(user, session, '', true, target.id); return { pending: true }; }
      return complete(user, session, games.join(user, openId), false);
    }
    function action(user, type, data, session) {
      var result, userId = id(user);
      if (type.indexOf(prefix) !== 0) { return false; }
      if (session && !overlay.isLobbySession(session) && !HOG.core.viewSessions.owns(user, 'panel:' + config.gameId, session)) { return false; }
      if (/:(?:create|invite|join)$/.test(type) && !HOG.core.viewSessions.canOpenGame(user, config.gameId)) { state.respond(session, data && data.requestId, 'Bitte schließe zuerst deine andere geöffnete Spiel- oder Hilfsansicht.'); return true; }
      if (session && overlay.isLobbySession(session)) { sessions[userId] = session; users[userId] = user; }
      if (state.locked()) { return state.reject(user, session, data, state.lockedMessage()); }
      expire();
      if (type === prefix + 'panel') { overlay.openPanel(user, data && data.panel); return true; }
      if (type === prefix + 'panel-close') { overlay.closePanel(user); return true; }
      if (type === prefix + 'list' || type === prefix + 'stats' || type === prefix + 'ranking') { state.tell(user, session, tools.isDraining && tools.isDraining() ? DRAINING_MESSAGE : '', true); return true; }
      if (tools.isDraining && tools.isDraining() && (type === prefix + 'create' || type === prefix + 'invite' || type === prefix + 'join')) { return state.reject(user, session, data, DRAINING_MESSAGE); }
      if ((type === prefix + 'create' || type === prefix + 'invite') && config.onCreate && config.onCreate(user, data || {}, session)) { if (tools.testMode && tools.testMode.warnFor) { tools.testMode.warnFor(user); } presence.playing({ players: [{ id: userId }] }); state.respond(session, data && data.requestId); delete sessions[userId]; delete users[userId]; return true; }
      if (type === prefix + 'create') { result = games.create(user, data || {}); }
      if (type === prefix + 'invite') { data = data || {}; data.private = true; result = games.create(user, data); }
      if (type === prefix + 'join') { result = games.join(user, data && data.id, data); }
      if (type === prefix + 'cancel') { presence.clearOwnedLobby(games, user); result = { changed: games.cancel(user) }; if (result.changed) { presence.clear(user); } presence.sync(games); }
      if (type === prefix + 'close') { close(user); return true; }
      if (!result) { return true; }
      if (result.entry && tools.announcements) { tools.announcements.announce(user, config, result.entry); }
      complete(user, session, result, true); state.respond(session, data && data.requestId, result.error); return true;
    }
    if (typeof setInterval === 'function') { timer = setInterval(expire, 60000); if (timer.unref) { timer.unref(); } }
    function humanMatch(game) { return !game || (!game.computer && Array.isArray(game.players) && game.players.length > 1 && !game.players.some(function (player) { return player.computer; })); }
    return { config: config, open: open, close: close, joinFromLink: joinFromLink, onEventReceived: action, onUserLeft: function (user) { state.clearJoin(user); presence.clearOwnedLobby(games, user); var changed = games.onUserLeft(user); presence.clear(user); overlay.closePanel(user); delete sessions[id(user)]; delete users[id(user)]; presence.sync(games); if (changed) { state.refresh('Ein offenes Spiel wurde geschlossen.'); } }, releasePlayers: function (players) { games.release(players); presence.clearPlayers(players); }, recordResult: function (winnerId, loserId, draw, game) { if (humanMatch(game)) { stats.recordResult(config.gameId, winnerId, loserId, draw); if (tools.season) { tools.season.recordResult(config.gameId, winnerId, loserId, draw); } state.invalidateRanking(); } }, leaderboard: state.ranking, statsFor: function (user) { return stats.forUser(user, config.gameId); }, playedBy: function (user) { return Number(stats.forUser(user, config.gameId).humanGames) > 0; }, getOpenGames: function (user) { return state.locked() ? [] : games.list(user); }, drain: function () { var cancelled = games.cancelAll(); presence.clearEntries(cancelled); if (cancelled.length) { state.refresh(DRAINING_MESSAGE); } }, notifyShutdown: function () { state.refresh('Die Hall of Games startet gleich neu; laufende Partien werden nicht erhalten bleiben.'); }, dispose: function () { if (timer) { clearInterval(timer); } } };
  } };
};
