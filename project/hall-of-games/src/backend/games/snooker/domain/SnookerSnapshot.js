// Projiziert den schlanken Framezustand für die Snooker-Tischansicht.
HOG.game.projectSnookerSnapshot = function (game, playerId, notice, state) {
  var own = game.players[0].id === String(playerId) ? game.players[0] : game.players[1], rival = game.players[0].id === own.id ? game.players[1] : game.players[0], target = state.target(game), marker = target === 'red' ? 'red-1' : target === 'colour' ? 'black' : target;
  return {
    variant: 'snooker', gameId: game.id, phase: game.phase, rolling: game.rolling, revision: game.revision, turnDeadline: game.turnDeadline, turnRemaining: game.turnDeadline ? Math.max(0, game.turnDeadline - Date.now()) : 0,
    mode: game.mode, level: game.level, turn: game.turn === String(playerId) ? 'you' : 'opponent', player: { nick: own.nick }, opponent: { nick: rival.nick },
    yourGroup: 'snooker', opponentGroup: 'snooker', yourBalls: [{ id: marker, onTable: true }], opponentBalls: [{ id: marker, onTable: true }], remaining: { snooker: state.reds(game).length }, targetLabel: target === 'red' ? 'Rot' : target === 'colour' ? 'Farbe' : ({ yellow: 'Gelb', green: 'Grün', brown: 'Braun', blue: 'Blau', pink: 'Pink', black: 'Schwarz' })[target], scores: { you: game.scores[own.id], opponent: game.scores[rival.id] },
    ballInHand: false, ballInHandHead: false, breakShot: false, rules: {}, breakChoice: null, winner: game.winner === String(playerId) ? 'you' : game.winner ? 'opponent' : null, board: game.board, notice: notice || ''
  };
};
