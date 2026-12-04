// Kleine, clientspezifische Projektion des sonst UI-freien Matchzustands.
HOG.game.projectEightBallSnapshot = function (game, playerId, notice, remaining) {
  var own = game.players[0].id === String(playerId) ? game.players[0] : game.players[1], ownGroup = game.groups[String(playerId)], target;
  var rival = game.players[0].id === own.id ? game.players[1] : game.players[0];
  function balls(group) { var result = [], number, first = group === 'voll' ? 1 : 9, last = group === 'voll' ? 7 : 15; if (!group) { return result; } for (number = first; number <= last; number += 1) { result.push({ id: number, onTable: !!game.onTable[number] }); } return result; }
  target = game.oppositeEight && ownGroup && remaining(ownGroup) === 0 ? game.eightTargets[String(playerId)] : null;
  return {
    gameId: game.id, phase: game.phase, rolling: game.rolling, revision: game.revision, turnDeadline: game.turnDeadline, turnRemaining: game.turnDeadline ? Math.max(0, game.turnDeadline - Date.now()) : 0,
    mode: game.mode, level: game.level, turn: game.turn === String(playerId) ? 'you' : 'opponent',
    player: { nick: own.nick }, opponent: { nick: rival.nick }, opponentGroup: game.groups[rival.id] || null, opponentBalls: balls(game.groups[rival.id]),
    remaining: { voll: remaining('voll'), halb: remaining('halb') }, yourGroup: ownGroup || null, yourBalls: balls(ownGroup), eightTarget: target,
    ballInHand: game.ballInHand === String(playerId), ballInHandHead: game.ballInHand === String(playerId) && !!game.ballInHandHead, breakShot: !!game.breakShot, rules: game.rules,
    breakChoice: game.breakDecision && game.breakDecision.chooser === String(playerId) ? { type: game.breakDecision.type, actions: game.breakDecision.actions } : null, winner: game.winner === String(playerId) ? 'you' : game.winner ? 'opponent' : null,
    board: game.board, notice: notice || ''
  };
};
