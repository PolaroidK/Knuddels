// Bindet die bestehende Pool-Computerplanung an das jeweils erlaubte Snooker-Ziel.
HOG.game.createSnookerComputerPlanning = function (games, candidates) {
  return {
    createPlanner: function (game) { var bot = game && game.computer; return !bot || game.phase !== 'active' || game.rolling || game.turn !== bot.id || game.removed ? null : HOG.game.createPoolShotPlanner(game.board, candidates(game), { level: game.level }); },
    start: function (game, shot) { var bot = game && game.computer; if (!bot || !shot || game.phase !== 'active' || game.rolling || game.turn !== bot.id || game.removed) { return { error: 'Der Computer ist gerade nicht am Zug.' }; } HOG.game.beginPoolShot(game, shot); return { game: game, shot: shot }; },
    isTurn: function (game) { return !!game.computer && game.phase === 'active' && !game.rolling && !game.removed && game.turn === game.computer.id; },
    activeCount: function () { return Object.keys(games).filter(function (id) { return games[id].computer && games[id].phase === 'active'; }).length; }
  };
};
