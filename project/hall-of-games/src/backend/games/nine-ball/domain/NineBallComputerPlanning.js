// Plant Computerstöße gegen die jeweils niedrigste noch aufliegende Kugel.
HOG.game.createNineBallComputerPlanning = function (games, candidates) {
  return {
    createPlanner: function (game) {
      var bot = game && game.computer;
      if (!bot || game.phase !== 'active' || game.rolling || game.turn !== bot.id || game.removed) { return null; }
      return HOG.game.createPoolShotPlanner(game.board, candidates(game), { level: game.level, ballInHand: game.ballInHand === bot.id, breakShot: game.breakShot });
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
