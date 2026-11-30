// Projiziert nur den für die 9-Ball-Tischansicht benötigten Matchzustand.
HOG.game.projectNineBallSnapshot = function (game, playerId, notice, lowest) {
  var own = game.players[0].id === String(playerId) ? game.players[0] : game.players[1], rival = game.players[0].id === own.id ? game.players[1] : game.players[0], target = lowest(game), nineOnTable = !!game.onTable[9];
  function ball(id) { return { id: id, onTable: !!game.onTable[id] }; }
  return {
    variant: 'nine-ball', gameId: game.id, phase: game.phase, rolling: game.rolling, revision: game.revision, turnDeadline: game.turnDeadline, turnRemaining: game.turnDeadline ? Math.max(0, game.turnDeadline - Date.now()) : 0,
    mode: game.mode, level: game.level, turn: game.turn === String(playerId) ? 'you' : 'opponent', player: { nick: own.nick }, opponent: { nick: rival.nick },
    yourGroup: 'nine', opponentGroup: 'nine', yourBalls: target ? [ball(target)] : [], opponentBalls: target === 9 ? [] : [ball(9)], remaining: { nine: Object.keys(game.onTable).filter(function (id) { return game.onTable[id]; }).length }, lowestBall: target,
    ballInHand: game.ballInHand === String(playerId), ballInHandHead: game.ballInHand === String(playerId) && !!game.ballInHandHead, breakShot: !!game.breakShot, rules: game.rules, breakChoice: null, winner: game.winner === String(playerId) ? 'you' : game.winner ? 'opponent' : null, board: game.board,
    notice: notice || (nineOnTable ? '' : 'Die Neun ist versenkt.')
  };
};
