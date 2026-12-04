// Verbindet Knuddelversi-Zuege mit der jeweils offenen Spielsitzung.
HOG.ui.createReversiEvents = function (match, callbacks) {
  var sessions = {}, timers = {}, MAX_PAYLOAD = 9000;
  callbacks = callbacks || {};
  function id(user) { return String(user.getUserId()); }
  function send(session, type, data) { if (session && session.sendEvent && JSON.stringify(data || {}).length <= MAX_PAYLOAD) { session.sendEvent(type, data); } }
  function stop(game) { if (game && timers[game.id]) { clearTimeout(timers[game.id]); delete timers[game.id]; } }
  function reportFinished(game) { if (game && game.phase === 'finished' && game.endReason !== 'resigned' && !game.presenceReported) { game.presenceReported = true; if (callbacks.onGameFinished) { callbacks.onGameFinished(game); } } }
  function publish(game, notice) { HOG.core.publishSessionState([game.player], [sessions], 'hog:reversi:state', function () { return match.snapshot(game, notice); }); }
  function scheduleComputer(game) { stop(game); if (game.phase === 'active' && game.turn === 2) { publish(game, 'Computer überlegt …'); timers[game.id] = setTimeout(function () { var result = match.computerMove(game); if (!result.error) { publish(result.game, result.notice); reportFinished(result.game); if (result.game.phase === 'active' && result.game.turn === 2) { scheduleComputer(result.game); } } }, HOG.core.computerTurns.thinkDelay()); } }
  function start(user, session, colour, level) { var result = match.start({ id: id(user), nick: user.getNick(), colour: colour, level: level }); if (result.error) { send(session, 'hog:reversi:error', { message: result.error }); return result; } sessions[id(user)] = session; publish(result.game, result.notice); return result; }
  return {
    startComputer: function (user, input, session) { var result, popup; result = match.start({ id: id(user), nick: user.getNick(), colour: input && input.colour, level: input && input.level }); if (result.error) { send(session, 'hog:reversi:error', { message: result.error }); return result; } popup = callbacks.openGame && callbacks.openGame(session, { matchId: result.game.id, playerCount: 1 }); sessions[id(user)] = popup || session; publish(result.game, result.notice); return result; },
    restore: function (user) { var game = match.getGame(id(user)), popup; if (!game || !callbacks.openForUser) { return null; } popup = callbacks.openForUser(user, { matchId: game.id, playerCount: game.players ? game.players.length : 1 }); if (popup) { sessions[id(user)] = popup; publish(game, 'Partie fortgesetzt.'); } return popup; },
    onEventReceived: function (user, type, data, session) {
      var playerId = id(user), game = match.getGame(playerId), result;
      if (session) { sessions[playerId] = session; }
      if (type === 'hog:reversi:connect') { if (game) { publish(game, 'Partie verbunden.'); } return; }
      if (type === 'hog:reversi:lobby') { if (game && game.phase === 'finished') { stop(game); match.remove(game); delete sessions[playerId]; if (callbacks.onFinishedExit) { callbacks.onFinishedExit(user); } } return; }
      if (type === 'hog:reversi:move') { result = match.move(playerId, data && data.row, data && data.column); if (result.error) { send(session, 'hog:reversi:error', { message: result.error }); return; } publish(result.game, result.notice); reportFinished(result.game); scheduleComputer(result.game); return; }
      if (type === 'hog:reversi:replay') { if (game) { stop(game); match.remove(game); start(user, session, game.player.colour, game.level); } return; }
      if (type === 'hog:reversi:resign') { result = match.resign(playerId); if (result.error) { send(session, 'hog:reversi:error', { message: result.error }); return; } stop(result.game); publish(result.game, result.notice); reportFinished(result.game); return; }
    },
    onUserLeft: function (user) { var playerId = id(user), game = match.getGame(playerId); if (game) { stop(game); match.remove(game); } delete sessions[playerId]; },
    hasGame: function (user) { return !!match.getGame(id(user)); }, activeGameCount: match.activeGameCount,
    notifyShutdown: function () { Object.keys(sessions).forEach(function (playerId) { var game = match.getGame(playerId); if (game) { publish(game, 'Die Hall of Games startet gleich neu; diese Partie wird beendet.'); } }); },
    drain: function () {}
  };
};
