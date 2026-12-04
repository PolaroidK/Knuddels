// Steuert Popup-Sitzungen, Zugzeit, Computerzüge und Wiederverbinden.
HOG.ui.createKnuddelmuehleEvents = function (match, callbacks) {
  var sessions = {}, contacts = {}, timers = {}, MAX_PAYLOAD = 9000, TURN_MS = 30000, COMPUTER_DELAY = HOG.core.computerTurns.thinkDelay(), CAPTURE_DELAY = 500, HEARTBEAT_MS = 40000, draining = false, computer = HOG.game.createKnuddelmuehleComputer();
  callbacks = callbacks || {};
  function id(user) { return String(user.getUserId()); }
  function send(session, type, data) { if (session && session.sendEvent && JSON.stringify(data || {}).length <= MAX_PAYLOAD) { session.sendEvent(type, data); } }
  function publish(game, notice) { HOG.core.publishSessionState(game.players, [sessions, contacts], 'hog:muehle:state', function (entry) { return match.snapshot(game, entry.id, notice); }); }
  function clear(game) { if (game && timers[game.id]) { clearTimeout(timers[game.id]); delete timers[game.id]; } }
  function forget(game) { if (game) { clear(game); game.players.forEach(function (entry) { delete sessions[entry.id]; delete contacts[entry.id]; }); match.remove(game); } }
  function finish(game, notice) { publish(game, notice); if (callbacks.onGameFinished) { callbacks.onGameFinished(game); } if (!game.players.some(function (entry) { return entry.computer; }) && callbacks.onFinished) { callbacks.onFinished(game); } forget(game); }
  function show(game) { HOG.core.openGameTables(game, sessions, callbacks.openGame, true); }
  function later(game, delay, work) { timers[game.id] = setTimeout(work, delay); if (timers[game.id].unref) { timers[game.id].unref(); } }
  function computerTurn(game) {
    var bot = game.players.filter(function (entry) { return entry.computer; })[0], plan, result;
    if (!bot || game.phase !== 'active' || game.turn !== bot.id) { return; }
    plan = computer.plan(game, game.level); if (!plan) { result = match.timeout(game); continueGame(result.game, result.notice); return; }
    result = plan.action.type === 'place' ? match.place(bot.id, plan.action.point) : match.move(bot.id, plan.action.from, plan.action.to);
    if (result.error) { return; }
    if (result.mill && plan.removal !== null) { publish(game, result.notice); later(game, CAPTURE_DELAY, function () { var captured = match.capture(bot.id, plan.removal); if (!captured.error) { continueGame(captured.game, captured.notice); } }); } else { continueGame(result.game, result.notice); }
  }
  function startTurn(game, notice) {
    var bot; clear(game); if (!game || game.phase !== 'active') { finish(game, notice); return; }
    bot = game.players.filter(function (entry) { return entry.computer && entry.id === game.turn; })[0];
    if (bot) { game.turnDeadline = null; publish(game, 'Computer überlegt …'); later(game, COMPUTER_DELAY, function () { computerTurn(game); }); return; }
    game.turnDeadline = game.timeoutEnabled ? Date.now() + TURN_MS : null; publish(game, notice);
    if (game.timeoutEnabled) { later(game, TURN_MS, function () { var result = match.timeout(game); if (!result.error) { continueGame(result.game, result.notice); } }); }
  }
  function continueGame(game, notice) { if (game.phase === 'finished') { clear(game); finish(game, notice); } else { startTurn(game, notice); } }
  function leave(playerId, notice) { var result = match.resign(playerId, notice); if (!result.error) { continueGame(result.game, result.notice); } return result; }
  function colorFor(settings, alternate) { var choice = settings && settings.colour, values = ['red', 'yellow', 'blue', 'green', 'orange', 'purple']; return values.indexOf(choice) !== -1 && choice !== alternate ? choice : values.filter(function (colour) { return colour !== alternate; })[0]; }
  function expireContacts() { HOG.core.expireContacts(contacts, HEARTBEAT_MS, match.getGame, function (playerId, game) { if (game) { leave(playerId, 'Gegner antwortet nicht mehr'); } else { delete contacts[playerId]; delete sessions[playerId]; } }); }
  if (typeof setInterval === 'function') { setInterval(expireContacts, 10000); }
  return {
    startFromLobby: function (entry, lobbySessions) { var options = entry.settings && entry.settings.options || {}, firstColour = colorFor(entry.players[0] && entry.players[0].options || options), players = entry.players.map(function (member, index) { return { id: member.id, nick: member.nick, colour: index ? colorFor(member.options, firstColour) : firstColour }; }), result; if (draining) { return { error: 'Die Hall of Games wird gerade aktualisiert.' }; } result = match.start(players); if (result.error) { return result; } result.game.timeoutEnabled = entry.settings.timeout !== false; result.game.players.forEach(function (member, index) { sessions[member.id] = lobbySessions[index]; contacts[member.id] = Date.now(); }); show(result.game); startTurn(result.game, result.notice); return result; },
    startComputer: function (user, settings, session) { var chosen = colorFor(settings), result; if (draining) { return null; } result = match.start([{ id: id(user), nick: user.getNick(), colour: chosen }, { id: 'muehle-computer-' + Date.now(), nick: 'Milo (KI)', computer: true, colour: colorFor({}, chosen) }]); if (result.error) { send(session, 'hog:muehle:error', { message: result.error }); return result; } result.game.timeoutEnabled = !settings || settings.timeout !== false; result.game.level = HOG.core.aiLevels.normalize(settings && settings.level); sessions[id(user)] = session; contacts[id(user)] = Date.now(); show(result.game); startTurn(result.game, 'Computerpartie gestartet. Du beginnst.'); return result; },
    restore: function (user) { var playerId = id(user), game = match.getGame(playerId), session; if (!game || !callbacks.openGameForUser) { return null; } session = callbacks.openGameForUser(user, { matchId: game.id, playerCount: game.players ? game.players.length : 1 }); if (session) { sessions[playerId] = session; contacts[playerId] = Date.now(); send(session, 'hog:muehle:state', match.snapshot(game, playerId, 'Partie verbunden.')); } return session; },
    onEventReceived: function (user, type, data, session) { var playerId = id(user), game, result; contacts[playerId] = Date.now(); if (session) { sessions[playerId] = session; } if (type === 'hog:muehle:ping') { return; } game = match.getGame(playerId); if (type === 'hog:muehle:connect') { if (game) { send(session, 'hog:muehle:state', match.snapshot(game, playerId, 'Partie verbunden.')); } return; } if (type === 'hog:muehle:replay' && callbacks.reopenLobby) { callbacks.reopenLobby(user); return; } if (type === 'hog:muehle:place') { result = match.place(playerId, data && data.point); } else if (type === 'hog:muehle:move') { result = match.move(playerId, data && data.from, data && data.to); } else if (type === 'hog:muehle:capture') { result = match.capture(playerId, data && data.point); } else if (type === 'hog:muehle:resign') { result = leave(playerId, 'Aufgegeben'); if (result.error) { send(session, 'hog:muehle:error', { message: result.error }); } return; } else { return; } if (result.error) { send(sessions[playerId], 'hog:muehle:error', { message: result.error }); } else { continueGame(result.game, result.notice); } },
    onUserLeft: function (user) { var playerId = id(user), game = match.getGame(playerId); delete sessions[playerId]; delete contacts[playerId]; if (game) { leave(playerId, 'Gegner hat die Partie verlassen'); } }, checkContacts: expireContacts, hasGame: function (user) { return !!match.getGame(id(user)); }, activeGameCount: match.activeGameCount, drain: function () { draining = true; }, notifyShutdown: function () { HOG.core.notifyGameShutdown(sessions, match.getGame, function (game) { publish(game, 'Die Hall of Games startet gleich neu; laufende Partien werden nicht erhalten bleiben.'); }); }
  };
};
