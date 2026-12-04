// Domain-Duell für Mau-Mau mit dem echten Kartenregelmodul.
'use strict';

const loader = require('../domain-loader');

module.exports = {
  id: 'mau-mau', title: 'Mau-Mau',
  play: function (options) {
    const context = loader.create(options.random, ['core/HogAiLevels.js', 'games/mau-mau/domain/MauMauDeck.js', 'games/mau-mau/domain/MauMauRules.js', 'games/mau-mau/domain/MauMauMatch.js', 'games/mau-mau/domain/MauMauComputer.js']), match = context.HOG.game.createMauMauMatch(options.random), computer = context.HOG.game.createMauMauComputer(), levels = options.firstA ? [options.levelA, options.levelB] : [options.levelB, options.levelA], game = match.start([{ id: 'a', nick: 'KI A', computer: true, level: levels[0], colour: 'red' }, { id: 'b', nick: 'KI B', computer: true, level: levels[1], colour: 'blue' }], { stacking: true }).game;
    let msA = 0, msB = 0, turns = 0;
    while (game.phase === 'active' && turns < 1200) {
      const player = game.players.find((entry) => entry.id === game.turn), started = options.now(), move = computer.plan(game, match, player.level), spent = options.elapsed(started), result = move.type === 'play' ? match.play(player.id, move.cardId, move.suit) : match.draw(player.id);
      if (result.error) { throw new Error(result.error); }
      if (player.hand.length === 1) { match.callMau(player.id); }
      if (player.id === 'a') { msA += spent; } else { msB += spent; }
      turns += 1;
    }
    if (game.phase !== 'finished') { throw new Error('Mau-Mau-Duell überschritt das Zuglimit.'); }
    const scoreA = game.winner === 'a' ? 1 : game.winner === 'b' ? 0 : 0.5;
    match.remove(game);
    return { scoreA: options.firstA ? scoreA : 1 - scoreA, msA: options.firstA ? msA : msB, msB: options.firstA ? msB : msA };
  }
};
