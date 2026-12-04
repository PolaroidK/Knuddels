// Domain-Duell für Knack mit den tatsächlichen Tausch- und Klopfregeln.
'use strict';

const loader = require('../domain-loader');

function act(match, game, player, move) {
  if (move.type === 'swap') { return match.swap(player.id, move.handId, move.tableId); }
  if (move.type === 'all') { return match.swapAll(player.id); }
  if (move.type === 'knock') { return match.knock(player.id); }
  return match.push(player.id);
}

module.exports = {
  id: 'knack', title: 'Knack',
  play: function (options) {
    const context = loader.create(options.random, ['core/HogAiLevels.js', 'games/knack/domain/KnackDeck.js', 'games/knack/domain/KnackScoring.js', 'games/knack/domain/KnackMatch.js', 'games/knack/domain/KnackComputer.js']), match = context.HOG.game.createKnackMatch(options.random), computer = context.HOG.game.createKnackComputer(options.random), levels = options.firstA ? [options.levelA, options.levelB] : [options.levelB, options.levelA], game = match.start([{ id: 'a', nick: 'KI A', computer: true, colour: 'red' }, { id: 'b', nick: 'KI B', computer: true, colour: 'blue' }]).game;
    let msA = 0, msB = 0, turns = 0;
    while (game.phase !== 'finished' && turns < 1000) {
      if (game.phase === 'round-end') { match.nextRound(game.players[0].id); continue; }
      const player = game.players.find((entry) => entry.id === game.turn), level = player.id === 'a' ? levels[0] : levels[1], started = options.now(), move = computer.plan(game, level), spent = options.elapsed(started), result = act(match, game, player, move || { type: 'push' });
      if (result.error) { throw new Error(result.error); }
      if (player.id === 'a') { msA += spent; } else { msB += spent; }
      turns += 1;
    }
    if (game.phase !== 'finished') { throw new Error('Knack-Duell überschritt das Zuglimit.'); }
    const scoreA = game.winner === 'a' ? 1 : game.winner === 'b' ? 0 : 0.5;
    match.remove(game);
    return { scoreA: options.firstA ? scoreA : 1 - scoreA, msA: options.firstA ? msA : msB, msB: options.firstA ? msB : msA };
  }
};
