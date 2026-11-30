// Führt eine 8-Ball-Solopartie gegen eine serverseitige Gesamtzeit aus.
HOG.game.createSpeedballMatch = function () {
  var state = HOG.game.createEightBallGameState(), shots = HOG.game.createEightBallShotResolver(state), LIMIT = 180000, PENALTY = 5000;
  function remaining(game) { return Math.max(0, game.deadline - Date.now()); }
  function snapshot(game, id, notice) {
    var result = HOG.game.projectEightBallSnapshot(game, id, notice, function (group) { return state.remaining(game, group); });
    result.variant = 'speedball'; result.mode = 'solo'; result.opponent = { nick: 'Zeitjagd' }; result.opponentGroup = null; result.opponentBalls = [];
    result.speedballLimit = game.speedballLimit; result.speedballRemaining = remaining(game); result.turn = 'you'; return result;
  }
  function validOutcome(game, outcome) {
    var index;
    if (!outcome || !outcome.board || !Array.isArray(outcome.board.balls) || outcome.board.balls.length !== game.board.balls.length || !Array.isArray(outcome.pocketed) || !Array.isArray(outcome.railBalls)) { return null; }
    for (index = 0; index < outcome.board.balls.length; index += 1) { if (!outcome.board.balls[index] || !isFinite(outcome.board.balls[index].x) || !isFinite(outcome.board.balls[index].y)) { return null; } }
    return outcome;
  }
  function startShot(id, data) {
    var game = state.get(id), length, x, y, cue, geometry, shot;
    if (!game || game.phase !== 'active' || game.rolling || game.turn !== String(id)) { return { error: 'Du bist gerade nicht am Zug.' }; }
    length = data && Math.sqrt(data.dx * data.dx + data.dy * data.dy); x = data && Number(data.cueX); y = data && Number(data.cueY); geometry = HOG.game.poolPhysics.geometry();
    if (!data || !isFinite(length) || length < .98 || length > 1.02 || !isFinite(data.power) || data.power < 1 || data.power > 100 || !isFinite(x) || !isFinite(y) || x < geometry.radius || x > geometry.width - geometry.radius || y < geometry.radius || y > geometry.height - geometry.radius || (game.breakShot || game.ballInHandHead) && x > geometry.headString) { return { error: 'Ungültiger Stoß.' }; }
    cue = game.board.balls.filter(function (ball) { return ball.id === 'cue'; })[0];
    if (!game.ballInHand && (!cue || Math.abs(cue.x - x) > .0001 || Math.abs(cue.y - y) > .0001)) { return { error: 'Die Weiße darf nur bei freier Platzierung versetzt werden.' }; }
    if (game.ballInHand && !HOG.game.poolBallPlacementLegal(game.board, x, y)) { return { error: 'Die Weiße darf keine andere Kugel berühren.' }; }
    shot = { dx: data.dx / length, dy: data.dy / length, power: data.power, cueX: x, cueY: y, safety: false, clientShotId: typeof data.clientShotId === 'string' && data.clientShotId.length <= 40 ? data.clientShotId : null }; HOG.game.beginPoolShot(game, shot); return { game: game, shot: shot };
  }
  function expire(game, notice) {
    if (!game || game.phase !== 'active') { return { error: 'Die Zeit läuft nicht mehr.' }; }
    game.phase = 'finished'; game.rolling = false; game.pendingShot = null; game.winner = game.players[1].id; game.revision += 1; return { game: game, notice: notice || 'Zeit abgelaufen – versuche es gleich noch einmal.' };
  }
  return {
    enter: function (id, nick) {
      var player = state.player(id, nick), existing = state.get(player.id), game;
      if (existing && existing.phase === 'finished') { state.remove(existing); existing = null; }
      if (existing) { return { game: existing, state: snapshot(existing, player.id, 'Speedball wiederhergestellt.') }; }
      game = state.create(player, state.computer(), 'medium', {}); game.solo = true; game.speedballLimit = LIMIT; game.deadline = Date.now() + LIMIT; game.timeoutEnabled = false; return { game: game, started: true, computer: true };
    },
    startOnline: function () { return { error: 'Speedball ist ein Einzelspiel.' }; },
    startShot: startShot,
    finishShot: function (id, outcome) {
      var game = state.get(id), result, rival, foul;
      if (!game || !game.rolling || game.turn !== String(id)) { return { error: 'Dieser Stoß ist nicht aktiv.' }; }
      outcome = validOutcome(game, outcome); if (!outcome) { return { error: 'Der Client hat kein gültiges Stoßergebnis übertragen.' }; }
      result = shots.finish(game, id, outcome); if (result.error || result.game.phase === 'finished') { return result; }
      rival = state.other(result.game, id); foul = result.game.ballInHand === rival.id; result.game.turn = String(id); result.game.ballInHand = foul ? String(id) : null; result.game.ballInHandHead = false;
      if (foul) { result.game.deadline -= PENALTY; }
      result.game.revision += 1; result.notice = foul ? 'Foul – 5 Sekunden Zeitstrafe, weiter geht’s.' : 'Weiter im Takt – du bleibst am Tisch.'; return result;
    },
    finishComputerShot: function () { return { error: 'Speedball hat keinen Computerzug.' }; },
    resolveBreakChoice: function (id, action) { return shots.resolveBreakChoice(state.get(id), id, action); },
    timeout: expire, expire: expire,
    resign: function (id) { return expire(state.get(id), 'Speedball aufgegeben.'); },
    remove: state.remove, getGame: state.get, isComputerTurn: function () { return false; }, activeGameCount: function () { return Object.keys(state.games).filter(function (key) { return state.games[key].phase === 'active'; }).length; }, snapshot: snapshot
  };
};
