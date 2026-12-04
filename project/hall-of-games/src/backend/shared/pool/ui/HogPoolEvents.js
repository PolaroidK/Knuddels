// Transport, Zeitsteuerung und Aufräumen für flüchtige 8-Ball-Sitzungen.
HOG.ui.createPoolEvents = function (match, callbacks, config) {
  var sessions = {}, contacts = {}, turnTimers = {}, gameTimers = {}, shotTimers = {}, aimTimes = {}, MAX_PAYLOAD = 9000, turnFlow, contactTimer;
  callbacks = callbacks || {};
  config = config || {}; var eventPrefix = config.eventPrefix || 'hog:8ball';
  function id(user) { return String(user.getUserId()); }
  function send(session, type, data) {
    return HOG.core.sendSessionEvent(session, type, data, MAX_PAYLOAD);
  }
  function snapshot(game, playerId, notice) { var state = match.snapshot(game, playerId, notice); if (game.feedback) { state.feedback = game.feedback; } return state; }
  function publish(game, notice) { HOG.core.publishSessionState(game.players, [sessions, contacts, aimTimes], eventPrefix + ':state', function (entry) { return snapshot(game, entry.id, notice); }); }
  function finishGame(game) { if (callbacks.onGameFinished) { callbacks.onGameFinished(game); } if (!game.computer && callbacks.onFinished) { callbacks.onFinished(game); } }
  function clearGameTimer(game) { if (gameTimers[game.id]) { clearTimeout(gameTimers[game.id]); delete gameTimers[game.id]; } }
  function startGameTimer(game) { var duration = typeof config.gameTimerMs === 'function' ? config.gameTimerMs(game) : config.gameTimerMs; clearGameTimer(game); if (!duration || !match.expire || game.phase !== 'active') { return; } gameTimers[game.id] = setTimeout(function () { var result = match.expire(game); if (!result.error) { publish(result.game, result.notice); finishGame(result.game); clean(result.game); } }, Math.max(1, duration)); if (gameTimers[game.id].unref) { gameTimers[game.id].unref(); } }
  function clean(game) { if (!game) { return; } turnFlow.clearTimers(game); clearGameTimer(game); game.players.forEach(function (entry) { delete sessions[entry.id]; delete contacts[entry.id]; delete aimTimes[entry.id]; }); match.remove(game); }
  turnFlow = HOG.ui.createPoolTurnFlow(match, { sessions: sessions, turnTimers: turnTimers, shotTimers: shotTimers, eventPrefix: eventPrefix, send: send, publish: publish, finishGame: finishGame, clean: clean });
  function showTable(game) { HOG.core.openGameTables(game, sessions, callbacks.openTable, true); }
  function leave(playerId, notice) {
    var result = match.resign(playerId, notice);
    if (result.error) { return result; }
    publish(result.game, result.notice); finishGame(result.game); clean(result.game); return result;
  }
  function expiredContacts() { HOG.core.expireContacts(contacts, 40000, match.getGame, function (playerId, game) { if (game) { leave(playerId, 'Gegner hat die Partie verlassen.'); } else { delete contacts[playerId]; delete sessions[playerId]; } }); }
  if (typeof setInterval === 'function') { contactTimer = setInterval(expiredContacts, 10000); if (contactTimer && contactTimer.unref) { contactTimer.unref(); } }
  return {
    startFromLobby: function (entry, lobbySessions) {
      var result = match.startOnline(entry.players, entry.settings.options);
      if (result.error) { return result; }
      result.game.timeoutEnabled = entry.settings.timeout !== false;
      result.game.players.forEach(function (player, index) { sessions[player.id] = lobbySessions[index]; contacts[player.id] = Date.now(); });
      showTable(result.game); startGameTimer(result.game); turnFlow.startTurn(result.game, 'Partie gestartet. ' + result.game.players[0].nick + ' beginnt.'); return result;
    },
    startComputer: function (user, input, session) {
      var settings = input || {}, result = match.enter(id(user), user.getNick(), 'computer', settings.level, settings);
      if (result.error) { send(session, eventPrefix + ':error', { message: result.error }); return result; }
      result.game.timeoutEnabled = settings.timeout !== false; sessions[id(user)] = session; contacts[id(user)] = Date.now();
      showTable(result.game); startGameTimer(result.game); turnFlow.startTurn(result.game, config.solo ? 'Speedball gestartet – räume deine Kugelgruppe und die Acht vor Ablauf der Zeit ab.' : 'Computerpartie gestartet.'); return result;
    },
    restore: function (user) {
      var playerId = id(user), game = match.getGame(playerId), session;
      if (!game || !callbacks.openTableForUser) { return null; }
      session = callbacks.openTableForUser(user, { matchId: game.id, playerCount: game.players.length });
      if (session) { sessions[playerId] = session; contacts[playerId] = Date.now(); send(session, eventPrefix + ':state', snapshot(game, playerId, 'Partie verbunden.')); }
      return session;
    },
    onEventReceived: function (user, type, data, session) {
      var playerId = id(user), started, ended, geometry;
      contacts[playerId] = Date.now(); if (session) { sessions[playerId] = session; }
      if (type === eventPrefix + ':ping') { return; }
      if (type === eventPrefix + ':connect') { started = match.getGame(playerId); if (started) { send(session, eventPrefix + ':state', snapshot(started, playerId, 'Partie verbunden.')); } return; }
      if (type === eventPrefix + ':resign') { ended = leave(playerId, 'Aufgegeben – Gegner gewinnt die Partie.'); if (ended.error) { send(session, eventPrefix + ':error', { message: ended.error }); } return; }
      if (type === eventPrefix + ':replay' && callbacks.reopenLobby) { callbacks.reopenLobby(user); return; }
      if (type === eventPrefix + ':break-choice') { ended = match.resolveBreakChoice(playerId, data && data.action); if (ended.error) { send(session, eventPrefix + ':error', { message: ended.error }); } else { turnFlow.startTurn(ended.game, ended.notice); } return; }
      if (type === eventPrefix + ':aim') {
        started = match.getGame(playerId);
        if (!started || started.phase !== 'active' || started.feedback || started.rolling || started.turn !== playerId || aimTimes[playerId] && Date.now() - aimTimes[playerId] < 200 || !data || typeof data.dx !== 'number' || typeof data.dy !== 'number' || typeof data.power !== 'number' || !isFinite(data.dx) || !isFinite(data.dy) || Math.abs(Math.sqrt(data.dx * data.dx + data.dy * data.dy) - 1) > .03 || !isFinite(data.power) || data.power < 0 || data.power > 100) { return; }
        geometry = HOG.game.poolPhysics.geometry();
        if (data.cueX !== undefined && (!isFinite(data.cueX) || !isFinite(data.cueY) || data.cueX < geometry.radius || data.cueX > geometry.width - geometry.radius || data.cueY < geometry.radius || data.cueY > geometry.height - geometry.radius)) { return; }
        aimTimes[playerId] = Date.now(); ended = started.players[0].id === playerId ? started.players[1] : started.players[0];
        if (!ended.computer) { send(sessions[ended.id], eventPrefix + ':aim', { dx: data.dx, dy: data.dy, power: Math.round(data.power), cueX: data.cueX, cueY: data.cueY }); }
        return;
      }
      if (type === eventPrefix + ':shot-start') {
        started = match.getGame(playerId);
        if (started && started.feedback) { send(session, eventPrefix + ':error', { message: 'Die Foulmeldung wird noch gezeigt.' }); return; }
        started = match.startShot(playerId, data); if (started.error) { send(session, eventPrefix + ':error', { message: started.error }); return; }
        turnFlow.assignShotId(started.game, started.shot);
        turnFlow.clearTimers(started.game);
        started.game.players.forEach(function (entry) { send(sessions[entry.id], eventPrefix + ':shot', started.shot); });
        return;
      }
      if (type === eventPrefix + ':shot-end' || type === eventPrefix + ':bot-shot-end') {
        started = match.getGame(playerId);
        if (!started || !started.rolling || !data || data.shotId !== started.pendingShotId) { return; }
        if (type === eventPrefix + ':shot-end' && started.turn === playerId) { ended = turnFlow.finish(started, playerId, false, data.outcome); if (ended && ended.game) { startGameTimer(ended.game); } }
        if (type === eventPrefix + ':bot-shot-end' && started.computer && started.turn === started.computer.id) { turnFlow.finish(started, playerId, true, data.outcome); }
      }
    },
    onUserLeft: function (user) { var playerId = id(user), game = match.getGame(playerId); delete sessions[playerId]; delete contacts[playerId]; if (game) { leave(playerId, 'Gegner hat die Partie verlassen.'); } },
    notifyShutdown: function () { HOG.core.notifyGameShutdown(sessions, match.getGame, function (game) { publish(game, 'Die Hall of Games startet gleich neu; laufende Partien werden nicht erhalten bleiben.'); }); },
    checkContacts: expiredContacts,
    hasGame: function (user) { return !!match.getGame(id(user)); }, activeGameCount: match.activeGameCount
  };
};
HOG.ui.createEightBallEvents = function (match, callbacks) { return HOG.ui.createPoolEvents(match, callbacks, { eventPrefix: 'hog:8ball' }); };
