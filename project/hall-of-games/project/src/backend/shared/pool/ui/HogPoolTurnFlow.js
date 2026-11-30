// Orchestriert Zugzeit, Computerstöße und den autoritativen Abschluss einer 8-Ball-Partie.
HOG.ui.createPoolTurnFlow = function (match, options) {
  var turnTimers = options.turnTimers, feedbackTimers = {}, nextShotId = 1, FEEDBACK_MS = 1800;
  var planning = HOG.game.createPoolPlanningQueue(match, function (game, shot) { startComputerShot(game, shot); });
  function clear(map, game) { if (map[game.id]) { clearTimeout(map[game.id]); delete map[game.id]; } }
  function clearTimers(game) { clear(turnTimers, game); clear(feedbackTimers, game); game.feedback = null; }
  function feedback(game, notice) {
    var event = { id: game.pendingShotId, message: notice, milliseconds: FEEDBACK_MS };
    clearTimers(game); game.feedback = event; game.turnDeadline = 0; options.publish(game, notice);
    feedbackTimers[game.id] = setTimeout(function () {
      if (game.phase === 'active' && !game.removed && game.feedback === event) { startTurn(game, ''); }
    }, FEEDBACK_MS);
    if (feedbackTimers[game.id].unref) { feedbackTimers[game.id].unref(); }
  }
  function finish(game, playerId, computer, outcome) {
    var result = computer ? match.finishComputerShot(game.computer.id, outcome) : match.finishShot(playerId, outcome);
    if (result.error) { return result; }
    if (result.game.phase === 'finished') { options.publish(result.game, result.notice); options.finishGame(result.game); options.clean(result.game); }
    else if (/^Foul\b/i.test(result.notice || '')) { feedback(result.game, result.notice); }
    else { startTurn(result.game, result.notice); }
    return result;
  }
  function startComputerShot(game, shot) {
    var started = match.startComputerShot(game, shot);
    if (started.error) { return; }
    assignShotId(game, started.shot); started.shot.aimDelay = HOG.core.computerTurns.delayFor('aim');
    game.players.forEach(function (entry) { if (!entry.computer) { options.send(options.sessions[entry.id], options.eventPrefix + ':bot-shot', started.shot); } });
  }
  function startTurn(game, notice) {
    clearTimers(game);
    if (game.phase !== 'active') { options.publish(game, notice); options.finishGame(game); options.clean(game); return; }
    if (game.breakDecision) { game.turnDeadline = 0; options.publish(game, notice); return; }
    if (match.isComputerTurn(game)) { options.publish(game, notice); planning.enqueue(game); return; }
    game.turnDeadline = game.timeoutEnabled === false ? 0 : Date.now() + 20000; options.publish(game, notice);
    if (game.timeoutEnabled === false) { return; }
    turnTimers[game.id] = setTimeout(function () { var result = match.timeout(game); if (!result.error) { startTurn(result.game, result.notice); } }, 20000);
    if (turnTimers[game.id].unref) { turnTimers[game.id].unref(); }
  }
  function boardAtShotStart(game) {
    return { balls: game.board.balls.map(function (ball) { return { id: ball.id, x: ball.x, y: ball.y, out: !!ball.out }; }) };
  }
  function assignShotId(game, shot) { shot.shotId = game.id + '-' + nextShotId++; shot.board = boardAtShotStart(game); game.pendingShotId = shot.shotId; }
  return { assignShotId: assignShotId, clearTimers: clearTimers, finish: finish, startTurn: startTurn };
};
HOG.ui.createEightBallTurnFlow = function (match, options) {
  options.eventPrefix = options.eventPrefix || 'hog:8ball';
  return HOG.ui.createPoolTurnFlow(match, options);
};
