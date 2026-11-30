// Transport und Zeitsteuerung für serverautoritative 4-Knuddel-Partien.
HOG.ui.createFourKnuddelEvents = function (match, callbacks) {
  var sessions = {}, timers = {}, contacts = {}, MAX_PAYLOAD = 9000, TURN_MS = 30000, HEARTBEAT_MS = 40000, computer = HOG.game.createFourKnuddelComputer(), computerDriver;
  callbacks = callbacks || {};
  function id(user) { return String(user.getUserId()); }
  function send(session, type, data) { if (session && session.sendEvent && JSON.stringify(data || {}).length <= MAX_PAYLOAD) { session.sendEvent(type, data); } }
  function colourFor(settings, alternate) { var colours = HOG.core.playerColours.values, value = settings && settings.colour; return colours.indexOf(value) >= 0 && value !== alternate ? value : colours.filter(function (entry) { return entry !== alternate; })[0]; }
  function clear(game) { if (game && timers[game.id]) { clearTimeout(timers[game.id]); delete timers[game.id]; } if (computerDriver) { computerDriver.cancel(game); } }
  function publish(game, notice) { HOG.core.publishSessionState(game.players, [sessions, contacts], 'hog:four:state', function (entry) { return match.snapshot(game, entry.id, notice); }); }
  function finished(game) { if (callbacks.onGameFinished) { callbacks.onGameFinished(game); } if (!game.players.some(function (entry) { return entry.computer; }) && callbacks.onFinished) { callbacks.onFinished(game); } }
  function forget(game) { if (game) { clear(game); game.players.forEach(function (entry) { delete sessions[entry.id]; delete contacts[entry.id]; }); match.remove(game); } }
  function showGame(game) { HOG.core.openGameTables(game, sessions, callbacks.openGame, true); }
  function firstColumn(game) { var column; for (column = 0; column < game.board[0].length; column += 1) { if (!game.board[0][column]) { return column; } } return null; }
  computerDriver = HOG.core.computerTurns.createDriver({
    isComputerTurn: function (game) { return game && game.phase === 'active' && game.players.some(function (entry) { return entry.computer && entry.id === game.turn; }); },
    viewFor: function (game) { return HOG.core.aiView.viewFor(game, game.turn); },
    chooseMove: function (view, context) { return computer.chooseMove(view, context); },
    fallbackMove: firstColumn,
    applyMove: function (game, column) { var result = match.drop(game.turn, column); if (result.error) { throw new Error(result.error); } startTurn(result.game, result.notice); },
    onError: function (error, game) { if (callbacks.onComputerError) { callbacks.onComputerError(error, game); } }
  });
  function startTurn(game, notice) {
    clear(game);
    if (!game || game.phase !== 'active') { publish(game, notice); finished(game); forget(game); return; }
    if (game.players.some(function (entry) { return entry.computer && entry.id === game.turn; })) {
      game.turnDeadline = null; publish(game, notice || 'Computer überlegt …');
      computerDriver.schedule(game, { level: game.computerLevel, profile: HOG.core.aiLevels.profile(game.computerLevel), seat: game.turn, rng: ((HOG.core && HOG.core.random && HOG.core.random.next) || function () { return 0.5; }), deadline: Date.now() + HOG.core.aiLevels.profile(game.computerLevel).timeBudgetMs });
      return;
    }
    game.turnDeadline = game.timeoutEnabled ? Date.now() + TURN_MS : null; publish(game, notice);
    if (!game.timeoutEnabled) { return; }
    timers[game.id] = setTimeout(function () { var result = match.timeout(game); if (!result.error) { startTurn(result.game, result.notice); } }, TURN_MS);
    if (timers[game.id].unref) { timers[game.id].unref(); }
  }
  function leave(playerId, notice) { var result = match.resign(playerId, notice); if (!result.error) { startTurn(result.game, result.notice); } return result; }
  function expireContacts() { HOG.core.expireContacts(contacts, HEARTBEAT_MS, match.getGame, function (playerId, game) { if (game) { leave(playerId, 'Gegner antwortet nicht mehr – Partie gewonnen.'); } else { delete contacts[playerId]; delete sessions[playerId]; } }); }
  if (typeof setInterval === 'function') { setInterval(expireContacts, 10000); }
  return {
    startFromLobby: function (entry, lobbySessions) {
      var settings = entry.settings || {}, firstColour = colourFor(entry.players[0] && entry.players[0].options || settings.options), players = entry.players.map(function (member, index) { return { id: member.id, nick: member.nick, colour: index ? colourFor(member.options, firstColour) : firstColour }; }), result = match.start(players);
      if (result.error) { return result; }
      result.game.timeoutEnabled = entry.settings.timeout !== false;
      result.game.players.forEach(function (player, index) { sessions[player.id] = lobbySessions[index]; contacts[player.id] = Date.now(); });
      showGame(result.game); startTurn(result.game, result.game.players[0].nick + ' beginnt.'); return result;
    },
    startComputer: function (user, input, session) {
      var settings = input || {}, result = match.startComputer({ id: id(user), nick: user.getNick(), colour: colourFor(settings) }, { level: settings.level }), computerFirst;
      if (result.error) { send(session, 'hog:four:error', { message: result.error }); return result; }
      computerFirst = result.game.players[0].computer;
      result.game.timeoutEnabled = settings.timeout !== false; sessions[id(user)] = session; contacts[id(user)] = Date.now();
      showGame(result.game); startTurn(result.game, computerFirst ? 'Computerpartie gestartet. Mika beginnt.' : 'Computerpartie gestartet. Du beginnst.'); return result;
    },
    restore: function (user) {
      var playerId = id(user), game = match.getGame(playerId), session;
      if (!game || !callbacks.openGameForUser) { return null; }
      session = callbacks.openGameForUser(user, { matchId: game.id, playerCount: game.players ? game.players.length : 1 });
      if (session) { sessions[playerId] = session; contacts[playerId] = Date.now(); send(session, 'hog:four:state', match.snapshot(game, playerId, 'Partie verbunden.')); }
      return session;
    },
    onEventReceived: function (user, type, data, session) {
      var playerId = id(user), result, game;
      contacts[playerId] = Date.now(); if (session) { sessions[playerId] = session; }
      if (type === 'hog:four:ping') { return; }
      if (type === 'hog:four:connect') { game = match.getGame(playerId); if (game) { send(session, 'hog:four:state', match.snapshot(game, playerId, 'Partie verbunden.')); } return; }
      if (type === 'hog:four:drop') { result = match.drop(playerId, data && data.column); if (result.error) { send(session, 'hog:four:error', { message: result.error }); } else { startTurn(result.game, result.notice); } return; }
      if (type === 'hog:four:resign') { result = leave(playerId, 'Aufgegeben – Gegner gewinnt die Partie.'); if (result.error) { send(session, 'hog:four:error', { message: result.error }); } return; }
      if (type === 'hog:four:replay' && callbacks.reopenLobby) { callbacks.reopenLobby(user); }
    },
    onUserLeft: function (user) { var playerId = id(user), game = match.getGame(playerId); delete sessions[playerId]; delete contacts[playerId]; if (game) { leave(playerId, 'Gegner hat die Partie verlassen.'); } },
    notifyShutdown: function () { HOG.core.notifyGameShutdown(sessions, match.getGame, function (game) { publish(game, 'Die Hall of Games startet gleich neu; laufende Partien werden nicht erhalten bleiben.'); }); },
    checkContacts: expireContacts,
    hasGame: function (user) { return !!match.getGame(id(user)); }, activeGameCount: match.activeGameCount
  };
};
