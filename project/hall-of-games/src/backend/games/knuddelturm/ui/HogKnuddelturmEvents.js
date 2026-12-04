// Überträgt serverautoritativ entschiedene Turmzüge an beide Spielansichten.
HOG.ui.createKnuddelturmEvents = function (match, computer, callbacks) {
  var sessions = {}, timers = {}, TURN_MS = 35000, MAX_PAYLOAD = 9000, draining = false;
  callbacks = callbacks || {};
  function id(user) { return String(user.getUserId()); }
  function send(session, type, data) { if (session && session.sendEvent && JSON.stringify(data || {}).length <= MAX_PAYLOAD) { session.sendEvent(type, data); } }
  function clear(game) { if (game && timers[game.id]) { clearTimeout(timers[game.id]); delete timers[game.id]; } }
  function later(game, delay, work) { timers[game.id] = setTimeout(work, delay); if (timers[game.id].unref) { timers[game.id].unref(); } }
  // Das Ereignisprotokoll bleibt stabil; der Snapshot darf nur zusätzliche Renderdaten enthalten.
  function publish(game, notice) { HOG.core.publishSessionState(game.players, [sessions], 'hog:tower:state', function (entry) { return match.snapshot(game, entry.id, notice); }); }
  function finish(game, notice) { publish(game, notice); clear(game); if (callbacks.onGameFinished) { callbacks.onGameFinished(game); } if (!game.players.some(function (entry) { return entry.computer; }) && callbacks.onFinished) { callbacks.onFinished(game); } game.players.forEach(function (entry) { delete sessions[entry.id]; }); match.remove(game); }
  function computerTurn(game) {
    var move, selected, pulled, placed;
    if (!game || game.phase !== 'select' || !game.players.some(function (entry) { return entry.computer && entry.id === game.turn; })) { return; }
    move = computer.choose(game, game.computerLevel);
    if (!move) { finish(match.resign(game.turn, 'Die Turm-KI findet keinen sicheren Zug.').game, 'Die Turm-KI gibt auf.'); return; }
    selected = match.select(game.turn, move.blockId);
    if (selected.error) { finish(match.resign(game.turn, 'Die Turm-KI konnte keinen Klotz wählen.').game, 'Die Turm-KI gibt auf.'); return; }
    publish(game, 'Die Turm-KI prüft einen Klotz.');
    later(game, HOG.core.computerTurns.delayFor('action'), function () {
      if (game.phase !== 'selected') { return; }
      pulled = match.pull(game.turn, move.direction, move.force);
      if (pulled.error || pulled.finished) { if (pulled.game && pulled.game.phase === 'finished') { finish(pulled.game, pulled.notice); } return; }
      publish(game, 'Die Turm-KI zieht den Klotz kontrolliert heraus.');
      later(game, HOG.core.computerTurns.delayFor('action'), function () {
        if (game.phase !== 'holding') { return; }
        placed = match.place(game.turn, move.layer, move.slot);
        if (placed.error) { finish(match.resign(game.turn, 'Die Turm-KI konnte den Klotz nicht ablegen.').game, 'Die Turm-KI gibt auf.'); }
        else { continueGame(placed); }
      });
    });
  }
  function beginTurn(game, notice) {
    clear(game); if (game.phase === 'finished') { finish(game, notice); return; }
    if (game.players.some(function (entry) { return entry.computer && entry.id === game.turn; })) {
      game.turnDeadline = null; publish(game, 'Die Turm-KI überlegt …'); later(game, HOG.core.computerTurns.thinkDelay(), function () { computerTurn(game); }); return;
    }
    game.turnDeadline = game.timeoutEnabled === false ? null : Date.now() + TURN_MS; publish(game, notice);
    if (game.timeoutEnabled === false) { return; }
    timers[game.id] = setTimeout(function () { var result = match.timeout(game.turn); if (!result.error) { finish(result.game, result.notice); } }, TURN_MS); if (timers[game.id].unref) { timers[game.id].unref(); }
  }
  function continueGame(result) { if (result.finished || result.game.phase === 'finished') { finish(result.game, result.notice); } else if (result.game.phase === 'select' && !result.game.held) { beginTurn(result.game, result.notice); } else { publish(result.game, result.notice); } }
  function open(game) { HOG.core.openGameTables(game, sessions, callbacks.openGame, true); }
  function restore(user) { var playerId = id(user), game = match.getGame(playerId), session; if (!game || !callbacks.openGameForUser) { return null; } session = callbacks.openGameForUser(user, { matchId: game.id, playerCount: game.players ? game.players.length : 1 }); if (session) { sessions[playerId] = session; send(session, 'hog:tower:state', match.snapshot(game, playerId, 'Partie verbunden.')); } return session; }
  return {
    startFromLobby: function (entry, lobbySessions) { var result; if (draining) { return { error: 'Die Hall of Games wird gerade aktualisiert.' }; } result = match.start(entry.players); if (result.error) { return result; } result.game.timeoutEnabled = entry.settings.timeout !== false; result.game.players.forEach(function (member, index) { sessions[member.id] = lobbySessions[index]; }); open(result.game); beginTurn(result.game, result.notice); return result; },
    startComputer: function (user, input, session) { var settings = input || {}, human = { id: id(user), nick: user.getNick(), colour:settings.colour }, bot = { id: 'tower-computer-' + Date.now(), nick: 'Turmmeister (KI)', computer: true }, result = match.start(settings.beginner === 'Computer' ? [bot, human] : [human, bot]); if (result.error) { send(session, 'hog:tower:error', { message: result.error }); return result; } result.game.computerLevel = settings.level || 'medium'; result.game.timeoutEnabled = settings.timeout !== false; sessions[human.id] = session; open(result.game); beginTurn(result.game, settings.beginner === 'Computer' ? 'Die Turm-KI beginnt.' : 'Du beginnst gegen die Turm-KI.'); return result; },
    restore: restore,
    onEventReceived: function (user, type, data, session) {
      var playerId = id(user), game = match.getGame(playerId), result;
      if (session) { sessions[playerId] = session; }
      if (type === 'hog:tower:connect') { if (game) { send(sessions[playerId], 'hog:tower:state', match.snapshot(game, playerId, 'Knuddelturm ist bereit.')); } return; }
      if (type === 'hog:tower:replay' && callbacks.reopenLobby) { callbacks.reopenLobby(user); return; }
      if (type === 'hog:tower:select') { result = match.select(playerId, data && data.blockId); }
      else if (type === 'hog:tower:pull') { result = match.pull(playerId, data && data.direction, data && data.force); }
      else if (type === 'hog:tower:place') { result = match.place(playerId, data && data.layer, data && data.slot); }
      else if (type === 'hog:tower:resign') { result = match.resign(playerId); }
      else { return; }
      if (result.error) { send(sessions[playerId], 'hog:tower:error', { message: result.error }); return; }
      continueGame(result);
    },
    onUserLeft: function (user) { var game = match.getGame(id(user)), result; delete sessions[id(user)]; if (game) { result = match.resign(id(user), user.getNick() + ' hat den Turm verlassen.'); if (!result.error) { finish(result.game, result.notice); } } },
    activeGameCount: match.activeGameCount, hasGame: function (user) { return !!match.getGame(id(user)); }, drain: function () { draining = true; }, notifyShutdown: function () { HOG.core.notifyGameShutdown(sessions, match.getGame, function (game) { publish(game, 'Die Hall of Games startet gleich neu; die Partie wird nicht gespeichert.'); }); }
  };
};
