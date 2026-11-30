// Veröffentlicht persönliche Ansichten und taktet Würfe nach vollständiger Zugwiedergabe.
HOG.ui.createKnuddelleiterEvents = function (match, callbacks) {
  var sessions = {}, timers = {}, computer = HOG.game.createKnuddelleiterComputer(), draining = false, serial = 0;
  var TURN_MS = 30000, DICE_DELAY = 2204, STEP_MS = 240, ROUTE_MS = 1800, BOT_DELAY = HOG.core.computerTurns.thinkDelay(); callbacks = callbacks || {};
  function id(user) { return String(user.getUserId()); }
  function send(session, type, data) { if (session && session.sendEvent && JSON.stringify(data || {}).length <= 9000) { session.sendEvent(type, data); } }
  function publish(game, notice) { HOG.core.publishSessionState(game.players.filter(function (entry) { return !entry.computer && match.getGame(entry.id) === game; }), [sessions], 'hog:leiter:state', function (entry) { return match.snapshot(game, entry.id, notice); }); }
  function clear(game) { if (game && timers[game.id]) { clearTimeout(timers[game.id]); delete timers[game.id]; } }
  function later(game, delay, work) { clear(game); timers[game.id] = setTimeout(work, delay); if (timers[game.id].unref) { timers[game.id].unref(); } }
  function duration(result) { return (result.events || []).reduce(function (sum, event) {
    if (event.type === 'roll') { return sum + DICE_DELAY; }
    if (event.type === 'move') { return sum + Math.max(1, Math.abs(event.to - event.from)) * STEP_MS; }
    if (event.type === 'ladder' || event.type === 'chute') { return sum + ROUTE_MS; }
    return sum + (event.type === 'overshoot' ? 1200 : 180);
  }, 0); }
  function finished(game) {
    if (game._finishedHandled) { return; } game._finishedHandled = true;
    if (callbacks.onGameFinished) { callbacks.onGameFinished(game); }
    if (!game.players.some(function (entry) { return entry.computer; }) && callbacks.onFinished) {
      callbacks.onFinished(game, game.players.filter(function (entry) { return match.getGame(entry.id) === game; }).map(function (entry) { return entry.id; }));
    }
  }
  function schedule(game, notice, wait) {
    var active, sequence; if (!game) { return; } clear(game); wait = wait || 0;
    if (game.phase === 'finished') { game.turnDeadline = null; publish(game, notice); later(game, wait, function () { finished(game); }); return; }
    active = game.players[game.turnIndex]; sequence = game.eventSeq;
    if (active.computer) {
      game.turnDeadline = null; publish(game, notice); later(game, wait + BOT_DELAY, function () {
        if (game.phase === 'roll' && game.players[game.turnIndex] === active && game.eventSeq === sequence) { continueGame(computer.roll(match, active)); }
      }); return;
    }
    game.turnDeadline = game.timeoutEnabled ? Date.now() + wait + TURN_MS : null; publish(game, notice);
    if (game.timeoutEnabled) { later(game, wait + TURN_MS, function () {
      if (game.phase === 'roll' && game.players[game.turnIndex] === active && game.eventSeq === sequence) { continueGame(match.timeout(active.id)); }
    }); }
  }
  function continueGame(result) { if (result && !result.error && result.game) { schedule(result.game, result.notice, duration(result)); } }
  function begin(players, settings, lobbySessions) {
    var result = match.start(players); if (result.error) { return result; } result.game.timeoutEnabled = !settings || settings.timeout !== false;
    // Sitzungen gehören zur Lobbyreihenfolge; die zufällige Zugreihenfolge ist davon unabhängig.
    players.forEach(function (entry, index) { sessions[entry.id] = lobbySessions && lobbySessions[index] || sessions[entry.id]; });
    HOG.core.openGameTables(result.game, sessions, callbacks.openGame, true); schedule(result.game, result.notice, 0); return result;
  }
  function computers(user, settings) {
    var colours = HOG.core.playerColours.values, count = Math.max(2, Math.min(4, Number(settings.playerCount) || 2)), batch = ++serial;
    var list = [{ id: id(user), nick: user.getNick(), colour: settings.colour, level: settings.level }], names = ['Lumi (KI)', 'Taro (KI)', 'Nora (KI)'], index;
    for (index = 1; index < count; index += 1) { list.push({ id: 'leiter-computer-' + batch + '-' + index, nick: names[index - 1], colour: colours.filter(function (colour) { return colour !== settings.colour; })[index - 1], computer: true, level: settings.level }); }
    return list;
  }
  function restore(user) {
    var game = match.getGame(id(user)), session; if (!game || !callbacks.openGameForUser) { return null; }
    session = callbacks.openGameForUser(user, { matchId: game.id, playerCount: game.players.length });
    if (session) { sessions[id(user)] = session; send(session, 'hog:leiter:state', match.snapshot(game, id(user), null, true)); } return session;
  }
  function releaseResignedPlayer(user) { return match.releasePlayer(id(user)); }
  function onEvent(user, type, data, session) {
    var playerId = id(user), game = match.getGame(playerId), result, entry;
    if (session) { sessions[playerId] = session; }
    if (type === 'hog:leiter:connect' && game) { send(sessions[playerId], 'hog:leiter:state', match.snapshot(game, playerId, null, true)); return; }
    entry = game && game.players.filter(function (person) { return person.id === playerId; })[0];
    if (type === 'hog:leiter:replay' && entry && (game.phase === 'finished' || !entry.active)) { releaseResignedPlayer(user); delete sessions[playerId]; if (callbacks.reopenLobby) { callbacks.reopenLobby(user); } return; }
    if (type === 'hog:leiter:roll') { result = match.roll(playerId); }
    else if (type === 'hog:leiter:resign') { result = match.resign(playerId); }
    else { return; }
    if (result && result.error) { send(sessions[playerId], 'hog:leiter:error', { message: result.error }); }
    else { continueGame(result); }
  }
  function leave(user) {
    var game = match.getGame(id(user)), entry = game && game.players.filter(function (person) { return person.id === id(user); })[0]; delete sessions[id(user)];
    if (entry && entry.active && game.phase !== 'finished') { continueGame(match.resign(entry.id)); } releaseResignedPlayer(user);
  }
  return { startFromLobby: function (entry, lobbySessions) { return draining ? { error: 'Die Hall of Games wird gerade aktualisiert.' } : begin(entry.players.map(function (member) { return { id: member.id, nick: member.nick, colour: member.options.colour, level: entry.settings.level }; }), entry.settings, lobbySessions); },
    startComputer: function (user, settings, session) { if (draining) { return null; } sessions[id(user)] = session; return begin(computers(user, settings || {}), settings, [session]); },
    restore: restore, onEventReceived: onEvent, onUserLeft: leave, releaseInactive: releaseResignedPlayer,
    hasActiveGame: function (user) { var game = match.getGame(id(user)), entry = game && game.players.filter(function (person) { return person.id === id(user); })[0]; return !!entry && entry.active && game.phase !== 'finished'; },
    activeGameCount: match.activeGameCount, drain: function () { draining = true; }, notifyShutdown: function () { HOG.core.notifyGameShutdown(sessions, match.getGame, function (game) { publish(game, 'Die Hall of Games startet gleich neu.'); }); } };
};
