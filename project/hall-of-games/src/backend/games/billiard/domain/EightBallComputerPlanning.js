// Computerzug-spezifische Match-Operationen, getrennt von den 8-Ball-Regeln.
HOG.game.createEightBallComputerPlanning = function (games, remaining, candidates) {
  return {
    createPlanner: function (game) {
      var bot = game && game.computer, group, target;
      if (!bot || game.phase !== 'active' || game.rolling || game.turn !== bot.id || game.removed) { return null; }
      group = game.groups[bot.id]; target = game.oppositeEight && group && remaining(game, group) === 0 ? game.eightTargets[bot.id] : undefined;
      return HOG.game.createPoolShotPlanner(game.board, candidates(game, bot.id), { level: game.level, ballInHand: game.ballInHand === bot.id, breakShot: game.breakShot, group: group, remaining: group ? remaining(game, group) : 0, eightTarget: target });
    },
    start: function (game, shot) {
      var bot = game && game.computer;
      if (!bot || !shot || game.phase !== 'active' || game.rolling || game.turn !== bot.id || game.removed) { return { error: 'Der Computer ist gerade nicht am Zug.' }; }
      HOG.game.beginPoolShot(game, shot); return { game: game, shot: shot };
    },
    isTurn: function (game) { return !!game.computer && game.phase === 'active' && !game.rolling && !game.removed && game.turn === game.computer.id; },
    activeCount: function () { return Object.keys(games).filter(function (gameId) { return games[gameId].computer && games[gameId].phase === 'active'; }).length; }
  };
};
