// Vermittelt parallele Feldaktionen zwischen den beiden Knuddelminen-Spielern.
HOG.ui.createKnuddelminenEvents = function (match, callbacks) {
  var sessions = {}, draining = false, MAX_PAYLOAD = 9000;
  callbacks = callbacks || {};
  function id(user) { return String(user.getUserId()); }
  function send(session, type, data) { if (session && session.sendEvent && JSON.stringify(data || {}).length <= MAX_PAYLOAD) { session.sendEvent(type, data); } }
  function publish(game, notice) { HOG.core.publishSessionState(game.players, [sessions], 'hog:knuddelminen:state', function (entry) { return match.snapshot(game, entry.id, notice); }); }
  function show(game) { game.players.forEach(function (entry) { var popup = callbacks.openGame && callbacks.openGame(sessions[entry.id], { matchId: game.id, playerCount: game.players.length }); if (popup) { sessions[entry.id] = popup; } }); }
  function forget(game) { if (game) { game.players.forEach(function (entry) { delete sessions[entry.id]; }); match.remove(game); } }
  function finish(game, notice) { publish(game, notice); if (callbacks.onGameFinished) { callbacks.onGameFinished(game); } if (!game.solo && callbacks.onFinished) { callbacks.onFinished(game); } forget(game); }
  function continueGame(result) { if (result.finished || result.game.phase === 'finished') { finish(result.game, result.notice); } else { publish(result.game, result.notice); } }
  function failure(playerId, message) { send(sessions[playerId], 'hog:knuddelminen:error', { message: message }); }
  return {
    startFromLobby: function (entry, lobbySessions) {
      var result;
      if (draining) { return { error: 'Die Hall of Games wird gerade aktualisiert.' }; }
      result = match.start(entry.players, entry.settings && entry.settings.options && entry.settings.options.difficulty);
      if (result.error) { return result; }
      result.game.players.forEach(function (member, index) { sessions[member.id] = lobbySessions[index]; });
      show(result.game); publish(result.game, result.notice); return result;
    },
    startSolo: function (user, input, session) {
      var result;
      if (draining) { failure(id(user), 'Die Hall of Games wird gerade aktualisiert.'); return null; }
      result = match.start([{ id: id(user), nick: user.getNick() }], input && input.difficulty);
      if (result.error) { send(session, 'hog:knuddelminen:error', { message: result.error }); return result; }
      sessions[id(user)] = session; show(result.game); publish(result.game, result.notice); return result;
    },
    restore: function (user) {
      var game = match.getGame(id(user)), session;
      if (!game || !callbacks.openGameForUser) { return null; }
      session = callbacks.openGameForUser(user, { matchId: game.id, playerCount: game.players ? game.players.length : 1 });
      if (session) { sessions[id(user)] = session; send(session, 'hog:knuddelminen:state', match.snapshot(game, id(user), 'Partie verbunden.')); }
      return session;
    },
    onEventReceived: function (user, type, data, session) {
      var playerId = id(user), result, game;
      if (session) { sessions[playerId] = session; }
      game = match.getGame(playerId);
      if (type === 'hog:knuddelminen:connect') { if (game) { send(sessions[playerId], 'hog:knuddelminen:state', match.snapshot(game, playerId, 'Knuddelminen ist bereit.')); } return; }
      if (type === 'hog:knuddelminen:replay' && callbacks.reopenLobby) { callbacks.reopenLobby(user); return; }
      if (type === 'hog:knuddelminen:reveal') { result = match.reveal(playerId, data && data.row, data && data.column); }
      else if (type === 'hog:knuddelminen:flag') { result = match.flag(playerId, data && data.row, data && data.column); }
      else if (type === 'hog:knuddelminen:resign') { result = match.resign(playerId); }
      else { return; }
      if (!result || result.error) { failure(playerId, result && result.error || 'Das war gerade nicht möglich.'); return; }
      continueGame(result);
    },
    onUserLeft: function (user) { var game = match.getGame(id(user)), result; delete sessions[id(user)]; if (game) { result = match.resign(id(user), game.solo ? 'Alleinpartie beendet.' : user.getNick() + ' hat die Partie verlassen.'); if (!result.error) { continueGame(result); } } },
    hasGame: function (user) { return !!match.getGame(id(user)); },
    activeGameCount: match.activeGameCount,
    drain: function () { draining = true; },
    notifyShutdown: function () { Object.keys(sessions).forEach(function (playerId) { var game = match.getGame(playerId); if (game) { publish(game, 'Die Hall of Games startet gleich neu; diese Partie wird beendet.'); } }); }
  };
};
