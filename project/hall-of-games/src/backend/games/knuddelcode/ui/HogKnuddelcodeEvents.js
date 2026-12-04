// Vermittelt Knuddelcode-Ereignisse, Zugzeiten und Spielergebnisse.
HOG.ui.createKnuddelcodeEvents = function (match, callbacks) {
  var sessions = {}, timers = {}, draining = false, MAX_PAYLOAD = 9000, TURN_MS = 30000, computerDriver;
  callbacks = callbacks || {};
  function id(user) { return String(user.getUserId()); }
  function send(session, type, data) { if (session && session.sendEvent && JSON.stringify(data || {}).length <= MAX_PAYLOAD) { session.sendEvent(type, data); } }
  function timerKey(game, playerId) { return game.id + ':' + playerId; }
  function clear(game, playerId) {
    var keys;
    if (!game) { return; }
    keys = playerId ? [timerKey(game, playerId)] : Object.keys(timers).filter(function (key) { return key.indexOf(game.id + ':') === 0; });
    keys.forEach(function (key) { if (timers[key]) { clearTimeout(timers[key]); delete timers[key]; } }); if (!playerId && computerDriver) { computerDriver.cancel(game); }
  }
  function publish(game, notice) { HOG.core.publishSessionState(game.players, [sessions], 'hog:code:state', function (entry) { return match.snapshot(game, entry.id, notice); }); }
  function forget(game) { if (game) { clear(game); game.players.forEach(function (entry) { delete sessions[entry.id]; }); match.remove(game); } }
  function finish(game, notice) {
    publish(game, notice); clear(game);
    if (callbacks.onGameFinished) { callbacks.onGameFinished(game); }
    if (!game.computer && callbacks.onFinished) { callbacks.onFinished(game); }
    forget(game);
  }
  function show(game) { HOG.core.openGameTables(game, sessions, callbacks.openGame, true); }
  function beginTurn(game, notice) {
    if (!game || game.phase === 'finished') { if (game) { finish(game, notice); } return; }
    publish(game, notice);
    if (game.computer && game.mode !== 'Ich rate' && computerDriver) { computerDriver.schedule(game); }
    if (!game.timeoutEnabled || game.computer) { return; }
    game.players.forEach(function (entry) {
      var snapshot = match.snapshot(game, entry.id), key = timerKey(game, entry.id);
      if (!snapshot.canSetSecret && !snapshot.canGuess) { clear(game, entry.id); return; }
      if (timers[key]) { return; }
      timers[key] = setTimeout(function () { var result = match.timeout(game, entry.id); if (!result.error) { finish(result.game, result.notice); } }, TURN_MS);
      if (timers[key].unref) { timers[key].unref(); }
    });
  }
  computerDriver = HOG.core.computerTurns.createDriver({
    animationMs: 0,
    isComputerTurn: function (game) { return !!game && game.phase === 'active' && game.mode === 'KI rät meinen Code'; },
    viewFor: function (game) { var bot = game.players.filter(function (entry) { return entry.computer; })[0]; return match.snapshot(game, bot.id); },
    chooseMove: function () { return true; },
    applyMove: function (game) { var result = match.computerGuess(game); if (!result.error) { beginTurn(result.game, result.notice); } },
    onError: function () {}
  });
  return {
    startFromLobby: function (entry, lobbySessions) {
      var result;
      if (draining) { return { error: 'Die Hall of Games wird gerade aktualisiert.' }; }
      result = match.start(entry.players); if (result.error) { return result; }
      result.game.timeoutEnabled = entry.settings.timeout !== false;
      result.game.players.forEach(function (player, index) { sessions[player.id] = lobbySessions[index]; });
      show(result.game); beginTurn(result.game, result.notice); return result;
    },
    startComputer: function (user, input, session) {
      var result;
      if (draining) { send(session, 'hog:code:error', { message: 'Die Hall of Games wird gerade aktualisiert.' }); return null; }
      result = match.startComputer({ id: id(user), nick: user.getNick() }, input || {}); if (result.error) { send(session, 'hog:code:error', { message: result.error }); return result; }
      result.game.timeoutEnabled = !input || input.timeout !== false; sessions[id(user)] = session; show(result.game); beginTurn(result.game, result.notice); return result;
    },
    onEventReceived: function (user, type, data, session) {
      var playerId = id(user), result, game;
      if (session) { sessions[playerId] = session; }
      game = match.getGame(playerId);
      if (type === 'hog:code:connect') { if (game) { publish(game, 'Knuddelcode ist bereit.'); } return; }
      if (type === 'hog:code:replay' && callbacks.reopenLobby) { callbacks.reopenLobby(user); return; }
      if (type === 'hog:code:resign') { result = match.resign(playerId, 'Aufgegeben – Gegner gewinnt.'); if (result.error) { send(sessions[playerId], 'hog:code:error', { message: result.error }); } else { finish(result.game, result.notice); } return; }
      if (type === 'hog:code:set-secret') { result = match.setSecret(playerId, data && data.code); }
      else if (type === 'hog:code:guess') { result = match.guess(playerId, data && data.code); }
      else { return; }
      if (result.error) { send(sessions[playerId], 'hog:code:error', { message: result.error }); return; }
      clear(result.game, playerId);
      if (result.game.phase === 'finished') { finish(result.game, result.notice); } else { beginTurn(result.game, result.notice); }
    },
    restore: function (user) { var game = match.getGame(id(user)), session; if (!game || !callbacks.openGameForUser) { return null; } session = callbacks.openGameForUser(user, { matchId: game.id, playerCount: game.players ? game.players.length : 1 }); if (session) { sessions[id(user)] = session; publish(game, 'Partie verbunden.'); } return session; },
    onUserLeft: function (user) { var playerId = id(user), game = match.getGame(playerId), result; delete sessions[playerId]; if (!game) { return; } result = match.resign(playerId, 'Gegner hat die Partie verlassen.'); if (!result.error) { finish(result.game, result.notice); } },
    activeGameCount: match.activeGameCount,
    drain: function () { draining = true; },
    notifyShutdown: function () { var known = {}; Object.keys(sessions).forEach(function (playerId) { var game = match.getGame(playerId); if (game && !known[game.id]) { known[game.id] = true; publish(game, 'Die Hall of Games startet gleich neu; diese Partie wird nicht gespeichert.'); } }); },
    hasGame: function (user) { return !!match.getGame(id(user)); }
  };
};
