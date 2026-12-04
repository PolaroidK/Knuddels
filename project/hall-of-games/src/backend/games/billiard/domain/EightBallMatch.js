// Öffentliche 8-Ball-API: validiert Spielaktionen und delegiert Zustand und Regeln.
HOG.game.createEightBallMatch = function () {
  var state = HOG.game.createEightBallGameState(), shots = HOG.game.createEightBallShotResolver(state), computerPlanning = HOG.game.createEightBallComputerPlanning(state.games, state.remaining, shots.candidates);
  function snapshot(game, id, notice) { return HOG.game.projectEightBallSnapshot(game, id, notice, function (group) { return state.remaining(game, group); }); }
  function difficulty(level) { return level === 'easy' || level === 'medium' || level === 'hard' ? level : 'medium'; }
  function startShot(id, data) {
    var game = state.get(id), length, cue, x, y, shot, geometry;
    if (!game || game.phase !== 'active' || game.rolling || game.turn !== String(id)) { return { error: 'Du bist gerade nicht am Zug.' }; }
    length = data && Math.sqrt(data.dx * data.dx + data.dy * data.dy); x = data && Number(data.cueX); y = data && Number(data.cueY); geometry = HOG.game.poolPhysics.geometry();
    if (!data || !isFinite(length) || length < .98 || length > 1.02 || !isFinite(data.power) || data.power < 1 || data.power > 100 || !isFinite(x) || !isFinite(y) || x < geometry.radius || x > geometry.width - geometry.radius || y < geometry.radius || y > geometry.height - geometry.radius || (game.breakShot || game.ballInHandHead) && x > geometry.headString) { return { error: 'Ungültiger Stoß.' }; }
    cue = game.board.balls.filter(function (ball) { return ball.id === 'cue'; })[0]; if (!game.ballInHand && (!cue || Math.abs(cue.x - x) > .0001 || Math.abs(cue.y - y) > .0001)) { return { error: 'Die Weiße darf nur bei freier Platzierung versetzt werden.' }; }
    if (game.ballInHand && !HOG.game.poolBallPlacementLegal(game.board, x, y)) { return { error: 'Die Weiße darf keine andere Kugel berühren.' }; }
    if (data.safety && !game.rules.safetyShots) { return { error: 'Sicherheitsstöße sind für diese Partie nicht aktiviert.' }; }
    if (game.rules.callShot && !game.breakShot && !data.safety && (!Number.isInteger(data.callBall) || data.callBall < 1 || data.callBall > 15 || !Number.isInteger(data.callPocket) || data.callPocket < 0 || data.callPocket > 5)) { return { error: 'Wähle vor dem Stoß Kugel und Tasche für die Ansage.' }; }
    shot = { dx: data.dx / length, dy: data.dy / length, power: data.power, cueX: x, cueY: y, safety: !!data.safety, callBall: data.callBall, callPocket: data.callPocket, clientShotId: typeof data.clientShotId === 'string' && data.clientShotId.length <= 40 ? data.clientShotId : null }; HOG.game.beginPoolShot(game, shot); return { game: game, shot: shot };
  }
  function clientOutcome(game, outcome) {
    var ball;
    if (!outcome || !outcome.board || !Array.isArray(outcome.board.balls) || outcome.board.balls.length !== game.board.balls.length || !Array.isArray(outcome.pocketed) || !Array.isArray(outcome.railBalls)) { return null; }
    for (ball = 0; ball < outcome.board.balls.length; ball += 1) { if (!outcome.board.balls[ball] || !isFinite(outcome.board.balls[ball].x) || !isFinite(outcome.board.balls[ball].y)) { return null; } }
    outcome.safety = game.pendingShot.safety; outcome.callBall = game.pendingShot.callBall; outcome.callPocket = game.pendingShot.callPocket;
    return outcome;
  }
  function finishShot(id, computer, outcome) {
    var game = state.get(id), player = computer && game && game.computer;
    if (!game || !game.rolling || game.turn !== (player ? player.id : String(id)) || computer && !player) { return { error: computer ? 'Dieser Computerstoß ist nicht aktiv.' : 'Dieser Stoß ist nicht aktiv.' }; }
    outcome = clientOutcome(game, outcome);
    return !outcome ? { error: 'Der Client hat kein gültiges Stoßergebnis übertragen.' } : shots.finish(game, player ? player.id : id, outcome);
  }
  return {
    enter: function (id, nick, mode, level, settings) {
      var info = state.player(id, nick), existing = state.get(info.id), game;
      mode = mode || 'computer'; if (existing && existing.phase === 'finished') { state.remove(existing); existing = null; }
      if (existing) { return { game: existing, state: snapshot(existing, info.id, 'Partie wiederhergestellt.') }; }
      if (mode !== 'computer') { return { error: 'Online-Partien starten über die 8-Ball-Lobby.' }; }
      game = state.create(state.computer(), info, difficulty(level), settings); return { game: game, started: true, computer: true };
    },
    startOnline: function (players, settings) { var host = players && players[0], guest = players && players[1]; if (!host || !guest || state.get(host.id) || state.get(guest.id)) { return { error: 'Eine Partie konnte nicht gestartet werden.' }; } return { game: state.create(state.player(host.id, host.nick), state.player(guest.id, guest.nick), 'medium', settings), started: true }; },
    startShot: startShot,
    createComputerPlanner: computerPlanning.createPlanner,
    startComputerShot: computerPlanning.start,
    finishShot: function (id, outcome) { return finishShot(id, false, outcome); },
    finishComputerShot: function (id, outcome) { return finishShot(id, true, outcome); },
    resolveShot: function (game, id, outcome) { return shots.finish(game, id, outcome); },
    resolveBreakChoice: function (id, action) { return shots.resolveBreakChoice(state.get(id), id, action); },
    timeout: function (game) { var rival; if (!game || game.phase !== 'active' || game.rolling || game.breakDecision) { return { error: 'Der Zug ist nicht abgelaufen.' }; } rival = state.other(game, game.turn); game.turn = rival.id; game.ballInHand = rival.id; game.ballInHandHead = false; game.turnDeadline = 0; game.revision += 1; return { game: game, notice: 'Zeit abgelaufen – ' + rival.nick + ' erhält freie Platzierung der Weißen.' }; },
    resign: function (id, notice) { var game = state.get(id), rival; if (!game || game.phase !== 'active') { return { error: 'Es gibt keine laufende Partie.' }; } rival = state.other(game, id); game.phase = 'finished'; game.rolling = false; game.pendingShot = null; game.winner = rival.id; game.revision += 1; return { game: game, notice: notice || (game.computer ? 'Partie beendet.' : rival.nick + ' gewinnt die Partie.') }; },
    remove: state.remove, getGame: state.get, isComputerTurn: computerPlanning.isTurn, activeComputerGameCount: computerPlanning.activeCount, activeGameCount: function () { return Object.keys(state.games).filter(function (gameId) { return state.games[gameId].phase === 'active'; }).length; }, snapshot: snapshot
  };
};
