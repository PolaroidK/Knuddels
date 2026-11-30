// Isoliert Versandfehler und hält Zustände für die Wiederaufnahme verfügbar.
HOG.core.sendSessionEvent = function (session, type, data, maxCharacters) {
  var serialized;
  if (!session || !session.sendEvent) { return false; }
  serialized = JSON.stringify(data === undefined ? {} : data);
  if (!serialized || serialized.length > (maxCharacters || 9000)) { return false; }
  session.sendEvent(type, JSON.parse(serialized)); return true;
};
HOG.core.publishSessionState = function (players, maps, type, dataFor, onSent) {
  var failed = 0, logger;
  players.forEach(function (player) {
    var session = maps[0][player.id], data;
    try {
      data = dataFor(player);
      if (JSON.stringify(data).length > 9000) { failed += 1; return; }
      if (HOG.core.stateSync) { data = HOG.core.stateSync.remember(player.id, type, data, maps[0]); }
      if (session && HOG.core.viewSessions && HOG.core.viewSessions.gameForState(type) && (!session.getUser || !HOG.core.viewSessions.acceptsState(session.getUser(), type, session, data.id || data.gameId))) { failed += 1; return; }
      if (HOG.core.sendSessionEvent(session, type, data, 9500) && typeof onSent === 'function') { onSent(player, data); }
    }
    catch (error) { maps.forEach(function (map) { delete map[player.id]; }); failed += 1; }
  });
  if (failed && typeof KnuddelsServer !== 'undefined' && KnuddelsServer.getDefaultLogger) { logger = KnuddelsServer.getDefaultLogger(); if (logger && logger.info) { logger.info('HOG: ' + failed + ' Zustandsmeldung(en) konnten nicht versendet werden (' + type + ').'); } }
  return failed;
};
// Persönliche Abschlüsse werden einmal versendet; alte Partien behalten keine neue Sitzung.
HOG.core.createPersonalSessionPublisher = function (match, sessions, type) {
  var completed = {};
  function current(game) { return game.players.filter(function (entry) { return match.getGame(entry.id) === game; }); }
  function publish(game, notice) {
    HOG.core.publishSessionState(current(game).filter(function (entry) { return !entry.computer && !completed[game.id + ':' + entry.id]; }), [sessions], type,
      function (entry) { return match.snapshot(game, entry.id, notice); },
      function (entry, state) { if (state.personalExit) { completed[game.id + ':' + entry.id] = true; } });
  }
  function forget(game) {
    if (!game) { return; }
    current(game).forEach(function (entry) { delete sessions[entry.id]; });
    game.players.forEach(function (entry) { delete completed[game.id + ':' + entry.id]; }); match.remove(game);
  }
  function release(id) { if (match.getGame(id) && !match.releasePlayer(id)) { return false; } delete sessions[id]; return true; }
  return { publish: publish, forget: forget, release: release, remainingIds: function (game) { return current(game).map(function (entry) { return entry.id; }); } };
};
HOG.core.openGameTables = function (game, sessions, open, skipComputer) {
  var next;
  if (!open) { return; }
  if (HOG.core.computerNames && HOG.core.computerNames.assign) { HOG.core.computerNames.assign(game.players); }
  game.players.forEach(function (player) { if (!skipComputer || !player.computer) { next = open(sessions[player.id], { matchId: game.id, playerCount: game.players.length }); if (next) { sessions[player.id] = next; } } });
};
HOG.core.notifyGameShutdown = function (sessions, getGame, publish) {
  var known = {};
  Object.keys(sessions).forEach(function (playerId) { var game = getGame(playerId); if (game && !known[game.id]) { known[game.id] = true; publish(game); } });
};
