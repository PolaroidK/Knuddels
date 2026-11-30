// Vermittelt Knuddelmory-Ereignisse, Zugzeit, Aufloesung und Computerzuege.
HOG.ui.createKnuddelmoryEvents = function (match, callbacks) {
  var sessions = {}, contacts = {}, timers = {}, botTimers = {}, MAX_PAYLOAD = 9000, TURN_MS = 30000, REVEAL_MS = 1500, HEARTBEAT_MS = 40000, computerMemory = HOG.game.createKnuddelmoryComputerMemory(HOG.core.random);
  callbacks = callbacks || {};
  function id(user) { return String(user.getUserId()); }
  function send(session, type, data) { if (session && session.sendEvent && JSON.stringify(data || {}).length <= MAX_PAYLOAD) { session.sendEvent(type, data); } }
  function clear(game) { if (!game) { return; } if (timers[game.id]) { clearTimeout(timers[game.id]); delete timers[game.id]; } if (botTimers[game.id]) { clearTimeout(botTimers[game.id]); delete botTimers[game.id]; } }
  function publish(game, notice) { computerMemory.remember(game); HOG.core.publishSessionState(game.players, [sessions, contacts], 'hog:memory:state', function (entry) { return match.snapshot(game, entry.id, notice); }); }
  function finish(game, notice) { publish(game, notice); clear(game); if (callbacks.onGameFinished) { callbacks.onGameFinished(game); } if (game.solo && !game.abandoned && game.size === 'normal' && callbacks.onSoloFinished) { callbacks.onSoloFinished(game); } if (!game.computer && !game.solo && callbacks.onFinished) { callbacks.onFinished(game); } match.remove(game); game.players.forEach(function (entry) { delete sessions[entry.id]; delete contacts[entry.id]; }); }
  function computer(game) { return game.players.filter(function (entry) { return entry.computer; })[0]; }
  function available(game) { return game.cards.filter(function (card) { return card.state === 'back'; }).map(function (card) { return card.index; }); }
  function resolve(game) { var result = match.resolve(game); if (!result.error) { beginTurn(result.game, result.notice); } }
  function computerFlip(game) {
    var bot = computer(game), options, result;
    if (!bot || game.phase !== 'active' || game.turn !== bot.id) { return; }
    options = available(game); if (!options.length) { return; }
    result = match.flip(bot.id, computerMemory.pick(game, options));
    if (result.error) { return; }
    publish(game, result.notice);
    if (result.finished) { finish(game, result.notice); return; }
    if (result.resolving) { botTimers[game.id] = setTimeout(function () { resolve(game); }, REVEAL_MS); return; }
    publish(game, bot.nick + ' wählt die zweite Karte …'); botTimers[game.id] = setTimeout(function () { computerFlip(game); }, HOG.core.computerTurns.thinkDelay());
  }
  function beginTurn(game, notice) {
    var bot = computer(game); clear(game);
    if (!game || game.phase === 'finished') { finish(game, notice); return; }
    game.turnDeadline = game.timeoutEnabled ? Date.now() + TURN_MS : null; publish(game, notice);
    if (bot && game.turn === bot.id) { publish(game, bot.nick + ' merkt sich die Karten …'); botTimers[game.id] = setTimeout(function () { computerFlip(game); }, HOG.core.computerTurns.thinkDelay()); return; }
    if (!game.timeoutEnabled) { return; }
    timers[game.id] = setTimeout(function () { var result = match.timeout(game); if (!result.error) { if (result.finished) { finish(result.game, result.notice); } else { beginTurn(result.game, result.notice); } } }, TURN_MS);
  }
  function leave(playerId, notice) { var result = match.resign(playerId, notice); if (!result.error) { finish(result.game, result.notice); } return result; }
  function show(game) { HOG.core.openGameTables(game, sessions, callbacks.openGame, true); }
  function expireContacts() { HOG.core.expireContacts(contacts, HEARTBEAT_MS, match.getGame, function (playerId, game) { if (game) { leave(playerId, game.solo ? 'Alleinpartie beendet.' : 'Gegner antwortet nicht mehr – Partie gewonnen.'); } else { delete sessions[playerId]; delete contacts[playerId]; } }); }
  if (typeof setInterval === 'function') { setInterval(expireContacts, 10000); }
  return {
    startFromLobby: function (entry, lobbySessions) { var result = match.start(entry.players, entry.settings.options.fieldSize); if (result.error) { return result; } result.game.timeoutEnabled = entry.settings.timeout !== false; result.game.players.forEach(function (player, index) { sessions[player.id] = lobbySessions[index]; contacts[player.id] = Date.now(); }); show(result.game); beginTurn(result.game, result.game.players[0].nick + ' beginnt.'); return result; },
    startComputer: function (user, input, session) { var result = match.start([{ id: id(user), nick: user.getNick() }, { id: 'memory-computer-' + Date.now(), nick: 'Momo (KI)', computer: true }], input.fieldSize); if (result.error) { send(session, 'hog:memory:error', { message: result.error }); return result; } result.game.computer = true; result.game.botLevel = input.level || 'medium'; result.game.timeoutEnabled = input.timeout !== false; sessions[id(user)] = session; contacts[id(user)] = Date.now(); show(result.game); beginTurn(result.game, 'Computerpartie gestartet.'); return result; },
    startSolo: function (user, input, session) { var result = match.start([{ id: id(user), nick: user.getNick() }], input.fieldSize); if (result.error) { send(session, 'hog:memory:error', { message: result.error }); return result; } result.game.timeoutEnabled = false; sessions[id(user)] = session; contacts[id(user)] = Date.now(); show(result.game); beginTurn(result.game, 'Alleinpartie gestartet.'); return result; },
    restore: function (user) { var playerId = id(user), game = match.getGame(playerId), session; if (!game || !callbacks.openGameForUser) { return null; } session = callbacks.openGameForUser(user, { matchId: game.id, playerCount: game.players ? game.players.length : 1 }); if (session) { sessions[playerId] = session; contacts[playerId] = Date.now(); send(session, 'hog:memory:state', match.snapshot(game, playerId, 'Partie verbunden.')); } return session; },
    onEventReceived: function (user, type, data, session) { var playerId = id(user), result, game; contacts[playerId] = Date.now(); if (session) { sessions[playerId] = session; } if (type === 'hog:memory:ping') { return; } if (type === 'hog:memory:connect') { game = match.getGame(playerId); if (game) { send(session, 'hog:memory:state', match.snapshot(game, playerId, 'Partie verbunden.')); } return; } if (type === 'hog:memory:flip') { result = match.flip(playerId, data && data.index); if (result.error) { send(session, 'hog:memory:error', { message: result.error }); return; } clear(result.game); publish(result.game, result.notice); if (result.finished) { finish(result.game, result.notice); } else if (result.resolving) { timers[result.game.id] = setTimeout(function () { resolve(result.game); }, REVEAL_MS); } else { beginTurn(result.game, result.notice); } return; } if (type === 'hog:memory:resign') { game = match.getGame(playerId); result = leave(playerId, game && game.solo ? 'Alleinpartie beendet.' : 'Aufgegeben – Gegner gewinnt die Partie.'); if (result.error) { send(session, 'hog:memory:error', { message: result.error }); } return; } if (type === 'hog:memory:replay' && callbacks.reopenLobby) { callbacks.reopenLobby(user); } },
    onUserLeft: function (user) { var playerId = id(user), game = match.getGame(playerId); delete sessions[playerId]; delete contacts[playerId]; if (game) { leave(playerId, game.solo ? 'Alleinpartie beendet.' : 'Gegner hat die Partie verlassen.'); } },
    notifyShutdown: function () { HOG.core.notifyGameShutdown(sessions, match.getGame, function (game) { publish(game, 'Die Hall of Games startet gleich neu; laufende Partien werden nicht erhalten bleiben.'); }); }, checkContacts: expireContacts, hasGame: function (user) { return !!match.getGame(id(user)); }, activeGameCount: match.activeGameCount
  };
};
