// Vermittelt serverautoritative Knuffeln-Züge zwischen allen Mitspielern.
HOG.ui.createKnuffelnEvents = function (match, callbacks) {
  var sessions = {}, timers = {}, draining = false, MAX_PAYLOAD = 9000, computer = HOG.game.createKnuffelnComputer(HOG.game.createKnuffelnRules());
  callbacks = callbacks || {};
  function id(user) { return String(user.getUserId()); }
  function send(session, type, data) { if (session && session.sendEvent && JSON.stringify(data || {}).length <= MAX_PAYLOAD) { session.sendEvent(type, data); } }
  function publish(game, notice) { HOG.core.publishSessionState(game.players, [sessions], 'hog:knuffeln:state', function (entry) { return match.snapshot(game, entry.id, notice); }); }
  function failure(playerId, message) { send(sessions[playerId], 'hog:knuffeln:error', { message: message }); }
  function show(game) { var next; if (HOG.core.computerNames) { HOG.core.computerNames.assign(game.players); } game.players.forEach(function (player) { if (!player.computer) { next = callbacks.openGame && callbacks.openGame(sessions[player.id], { matchId: game.id, playerCount: game.players.length }); if (next) { sessions[player.id] = next; } } }); }
  function clear(game) { if (game && timers[game.id]) { clearTimeout(timers[game.id]); delete timers[game.id]; } }
  function forget(game) { if (game) { clear(game); game.players.forEach(function (entry) { delete sessions[entry.id]; }); match.remove(game); } }
  function finish(game, notice) { publish(game, notice); if (callbacks.onGameFinished) { callbacks.onGameFinished(game); } if (callbacks.onFinished) { callbacks.onFinished(game); } forget(game); }
  function scheduleComputer(game) {
    clear(game);
    timers[game.id] = setTimeout(function () { computerTurn(game); }, HOG.core.computerTurns.delayFor('roll'));
    if (timers[game.id].unref) { timers[game.id].unref(); }
  }
  function computerTurn(game) {
    var bot = game.players.filter(function (entry) { return entry.computer && entry.id === game.turn; })[0], view, choice, keep;
    if (!bot || game.phase !== 'active') { return; }
    if (!game.rolls) {
      match.roll(bot.id, []);
      publish(game, 'Computer würfelt (1/3).');
      scheduleComputer(game);
      return;
    }
    view = match.snapshot(game, bot.id, 'Computer würfelt.'); keep = computer.chooseKeep(view, bot.level || 'Mittel');
    if (game.rolls < 3 && keep.length < 5) {
      match.roll(bot.id, keep);
      publish(game, 'Computer würfelt (' + game.rolls + '/3).');
      scheduleComputer(game);
      return;
    }
    view = match.snapshot(game, bot.id, 'Computer würfelt.'); choice = computer.chooseCategory(view, bot.level || 'Mittel');
    if (choice) { continueGame(match.score(bot.id, choice)); }
  }
  function continueGame(result) {
    var bot;
    if (result.finished || result.game.phase === 'finished') { finish(result.game, result.notice); return; }
    publish(result.game, result.notice); bot = result.game.players.filter(function (entry) { return entry.computer && entry.id === result.game.turn; })[0];
    if (bot) { scheduleComputer(result.game); }
  }
  return {
    startFromLobby: function (entry, lobbySessions) {
      var result;
      if (draining) { return { error: 'Die Hall of Games wird gerade aktualisiert.' }; }
      result = match.start(entry.players); if (result.error) { return result; }
      result.game.players.forEach(function (member, index) { sessions[member.id] = lobbySessions[index]; }); show(result.game); publish(result.game, result.notice); return result;
    },
    startComputer: function (user, session, level) {
      var result, playerId = id(user);
      if (draining) { failure(playerId, 'Die Hall of Games wird gerade aktualisiert.'); return null; }
      result = match.start([{ id: playerId, nick: user.getNick() }, { id: 'knuffeln-computer-' + Date.now(), nick: 'Milo (KI)', computer: true, level: level || 'Mittel' }]);
      if (result.error) { failure(playerId, result.error); return null; }
      sessions[playerId] = session; show(result.game); continueGame(result); return result.game;
    },
    restore: function (user) { var playerId = id(user), game = match.getGame(playerId), session; if (!game || !callbacks.openGameForUser) { return null; } session = callbacks.openGameForUser(user, { matchId: game.id, playerCount: game.players ? game.players.length : 1 }); if (session) { sessions[playerId] = session; send(session, 'hog:knuffeln:state', match.snapshot(game, playerId, 'Partie verbunden.')); } return session; },
    onEventReceived: function (user, type, data, session) {
      var playerId = id(user), result, game;
      if (session) { sessions[playerId] = session; }
      if (type === 'hog:knuffeln:connect') { game = match.getGame(playerId); if (game) { send(sessions[playerId], 'hog:knuffeln:state', match.snapshot(game, playerId, 'Knuffeln ist bereit.')); } return; }
      if (type === 'hog:knuffeln:replay' && callbacks.reopenLobby) { callbacks.reopenLobby(user); return; }
      if (type === 'hog:knuffeln:resign') { result = match.resign(playerId); }
      else if (type === 'hog:knuffeln:roll') { result = match.roll(playerId, data && data.held); }
      else if (type === 'hog:knuffeln:score') { result = match.score(playerId, data && data.categoryId); }
      else { return; }
      if (result.error) { failure(playerId, result.error); return; }
      continueGame(result);
    },
    onUserLeft: function (user) { var playerId = id(user), game = match.getGame(playerId), result; delete sessions[playerId]; if (game) { result = match.resign(playerId, user.getNick() + ' hat die Partie verlassen.'); if (!result.error) { continueGame(result); } } },
    activeGameCount: match.activeGameCount,
    hasGame: function (user) { return !!match.getGame(id(user)); },
    drain: function () { draining = true; },
    notifyShutdown: function () { Object.keys(sessions).forEach(function (playerId) { var game = match.getGame(playerId); if (game) { publish(game, 'Die Hall of Games startet gleich neu; diese Partie wird nicht gespeichert.'); } }); }
  };
};
