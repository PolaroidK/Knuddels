// Domain-Duell für Knuno; die KI erhält nur ihren regulären Spielzustand.
'use strict';

const loader = require('../domain-loader');

module.exports = {
  id: 'knuno', title: 'Knuno',
  play: function (options) {
    const context = loader.create(options.random, ['core/HogAiLevels.js', 'games/knuno/domain/KnunoMatch.js', 'games/knuno/domain/KnunoComputer.js']), match = context.HOG.game.createKnunoMatch(), computer = context.HOG.game.createKnunoComputer(), levels = options.firstA ? [options.levelA, options.levelB] : [options.levelB, options.levelA], game = match.start([{ id: 'a', nick: 'KI A', computer: true, level: levels[0] }, { id: 'b', nick: 'KI B', computer: true, level: levels[1] }], { stacking: true }).game;
    let msA = 0, msB = 0, turns = 0;
    while (game.phase === 'active' && turns < 1200) {
      const player = game.players[game.turn], started = options.now(), move = computer.plan(game, player.level), spent = options.elapsed(started), result = move.type === 'play' ? match.play(player.id, move.cardId, move.colour) : match.draw(player.id);
      if (result.error) { throw new Error(result.error); }
      if (player.hand.length === 1) { match.call(player.id); }
      if (player.id === 'a') { msA += spent; } else { msB += spent; }
      turns += 1;
    }
    if (game.phase !== 'finished') { throw new Error('Knuno-Duell überschritt das Zuglimit.'); }
    const scoreA = game.winner === 'a' ? 1 : game.winner === 'b' ? 0 : 0.5;
    match.remove(game);
    return { scoreA: options.firstA ? scoreA : 1 - scoreA, msA: options.firstA ? msA : msB, msB: options.firstA ? msB : msA };
  }
};
