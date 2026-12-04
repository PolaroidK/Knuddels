// Domain-Duell für Knuddelkästchen ohne Event- oder UI-Abhängigkeit.
'use strict';

const loader = require('../domain-loader');

module.exports = {
  id: 'knuddelkaestchen', title: 'Knuddelkästchen',
  play: function (options) {
    const context = loader.create(options.random, ['core/HogAiLevels.js', 'games/knuddelkaestchen/domain/KnuddelkaestchenMatch.js', 'games/knuddelkaestchen/domain/KnuddelkaestchenComputer.js']), match = context.HOG.game.createKnuddelkaestchenMatch(), computer = context.HOG.game.createKnuddelkaestchenComputer(match.edgeKeys), levels = options.firstA ? [options.levelA, options.levelB] : [options.levelB, options.levelA], game = match.start([{ id: 'a', nick: 'KI A', computer: true, level: levels[0], colour: 'red' }, { id: 'b', nick: 'KI B', computer: true, level: levels[1], colour: 'yellow' }]).game;
    let msA = 0, msB = 0;
    while (game.phase === 'active') {
      const player = game.players.find((entry) => entry.id === game.turn), started = options.now(), move = computer.choose(game, player.level), spent = options.elapsed(started), result = match.move(player.id, move);
      if (result.error) { throw new Error(result.error); }
      if (player.id === 'a') { msA += spent; } else { msB += spent; }
    }
    const scoreA = game.winner === 'a' ? 1 : game.winner === 'b' ? 0 : 0.5;
    match.remove(game);
    return { scoreA: options.firstA ? scoreA : 1 - scoreA, msA: options.firstA ? msA : msB, msB: options.firstA ? msB : msA };
  }
};
