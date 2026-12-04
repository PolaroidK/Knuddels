// Öffentliche Snooker-Match-API: validiert Eingaben und delegiert Regeln und Computerzüge.
HOG.game.createSnookerMatch = function () {
  var state = HOG.game.createSnookerGameState(), shots = HOG.game.createSnookerShotResolver(state), planning = HOG.game.createSnookerComputerPlanning(state.games, shots.candidates);
  function snapshot(game, id, notice) { return HOG.game.projectSnookerSnapshot(game, id, notice, state); }
  function difficulty(level) { return level === 'easy' || level === 'medium' || level === 'hard' ? level : 'medium'; }
  function startShot(id, data) {
    var game = state.get(id), cue, length, x, y, geo = HOG.game.poolPhysics.geometry(), shot;
    if (!game || game.phase !== 'active' || game.rolling || game.turn !== String(id)) { return { error: 'Du bist gerade nicht am Zug.' }; }
    length = data && Math.sqrt(data.dx * data.dx + data.dy * data.dy); x = data && Number(data.cueX); y = data && Number(data.cueY);
    if (!data || !isFinite(length) || length < .98 || length > 1.02 || !isFinite(data.power) || data.power < 1 || data.power > 100 || !isFinite(x) || !isFinite(y) || x < geo.radius || x > geo.width - geo.radius || y < geo.radius || y > geo.height - geo.radius) { return { error: 'Ungültiger Stoß.' }; }
    cue = game.board.balls.filter(function (ball) { return ball.id === 'cue'; })[0];
    if (!cue || Math.abs(cue.x - x) > .0001 || Math.abs(cue.y - y) > .0001) { return { error: 'Die Weiße darf nicht versetzt werden.' }; }
    shot = { dx: data.dx / length, dy: data.dy / length, power: data.power, cueX: x, cueY: y, clientShotId: typeof data.clientShotId === 'string' && data.clientShotId.length <= 40 ? data.clientShotId : null };
    HOG.game.beginPoolShot(game, shot); return { game: game, shot: shot };
  }
  function outcome(game, result) {
    var index;
    if (!result || !result.board || !Array.isArray(result.board.balls) || result.board.balls.length !== game.board.balls.length || !Array.isArray(result.pocketed) || !Array.isArray(result.railBalls)) { return null; }
    for (index = 0; index < result.board.balls.length; index += 1) { if (!result.board.balls[index] || !isFinite(result.board.balls[index].x) || !isFinite(result.board.balls[index].y)) { return null; } }
    return result;
  }
  function finishShot(id, computer, result) {
    var game = state.get(id), player = computer && game && game.computer;
    if (!game || !game.rolling || game.turn !== (player ? player.id : String(id)) || computer && !player) { return { error: computer ? 'Dieser Computerstoß ist nicht aktiv.' : 'Dieser Stoß ist nicht aktiv.' }; }
    result = outcome(game, result); return !result ? { error: 'Der Client hat kein gültiges Stoßergebnis übertragen.' } : shots.finish(game, player ? player.id : id, result);
  }
  return {
    enter: function (id, nick, mode, level) { var info = state.player(id, nick), existing = state.get(info.id), game; if (existing && existing.phase === 'finished') { state.remove(existing); existing = null; } if (existing) { return { game: existing, state: snapshot(existing, info.id, 'Frame wiederhergestellt.') }; } if ((mode || 'computer') !== 'computer') { return { error: 'Online-Frames starten über die Snooker-Lobby.' }; } game = state.create(state.computer(), info, difficulty(level)); return { game: game, started: true, computer: true }; },
    startOnline: function (players) { var host = players && players[0], guest = players && players[1]; if (!host || !guest || state.get(host.id) || state.get(guest.id)) { return { error: 'Ein Frame konnte nicht gestartet werden.' }; } return { game: state.create(state.player(host.id, host.nick), state.player(guest.id, guest.nick), 'medium'), started: true }; },
    startShot: startShot, createComputerPlanner: planning.createPlanner, startComputerShot: planning.start, finishShot: function (id, result) { return finishShot(id, false, result); }, finishComputerShot: function (id, result) { return finishShot(id, true, result); },
    resolveBreakChoice: function () { return { error: 'Im Snooker gibt es keine Anstoßentscheidung.' }; },
    timeout: function (game) { var rival; if (!game || game.phase !== 'active' || game.rolling) { return { error: 'Der Zug ist nicht abgelaufen.' }; } rival = state.other(game, game.turn); state.pass(game, game.turn); game.turnDeadline = 0; game.revision += 1; return { game: game, notice: 'Zeit abgelaufen – ' + rival.nick + ' ist am Zug.' }; },
    resign: function (id, notice) { var game = state.get(id), rival; if (!game || game.phase !== 'active') { return { error: 'Es gibt keinen laufenden Frame.' }; } rival = state.other(game, id); game.phase = 'finished'; game.rolling = false; game.pendingShot = null; game.winner = rival.id; game.revision += 1; return { game: game, notice: notice || (game.computer ? 'Frame beendet.' : rival.nick + ' gewinnt den Frame.') }; },
    remove: state.remove, getGame: state.get, isComputerTurn: planning.isTurn, activeComputerGameCount: planning.activeCount, activeGameCount: function () { return Object.keys(state.games).filter(function (id) { return state.games[id].phase === 'active'; }).length; }, snapshot: snapshot
  };
};
