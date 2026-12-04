// Domain-Duell für die vollständigen sieben Knuddelpoker-Runden.
'use strict';

const loader = require('../domain-loader');

module.exports = {
  id: 'knuddelpoker', title: 'Knuddelpoker',
  play: function (options) {
    const context = loader.create(options.random, ['core/HogAiLevels.js', 'games/knuddelpoker/domain/KnuddelpokerRules.js', 'games/knuddelpoker/domain/KnuddelpokerMatch.js', 'games/knuddelpoker/domain/KnuddelpokerComputer.js']), match = context.HOG.game.createKnuddelpokerMatch(options.random), computer = context.HOG.game.createKnuddelpokerComputer(), levels = options.firstA ? [options.levelA, options.levelB] : [options.levelB, options.levelA], game = match.start([{ id: 'a', nick: 'KI A', computer: true }, { id: 'b', nick: 'KI B', computer: true }]).game;
    let msA = 0, msB = 0, turns = 0;
    while (game.phase !== 'finished' && turns < 600) {
      if (game.phase === 'round-result') { const next = match.nextRound(game.turn); if (next.error) { throw new Error(next.error); } continue; }
      const player = game.players.find((entry) => entry.id === game.turn), level = player.id === 'a' ? levels[0] : levels[1], started = options.now(), plan = computer.plan(player, match.rules, level), spent = options.elapsed(started), result = plan.type === 'bank' ? match.bank(player.id) : match.roll(player.id, plan.held);
      if (result.error) { throw new Error(result.error); }
      if (player.id === 'a') { msA += spent; } else { msB += spent; }
      turns += 1;
    }
    if (game.phase !== 'finished') { throw new Error('Knuddelpoker-Duell überschritt das Zuglimit.'); }
    const first = game.ranking[0], scoreA = first.id === 'a' ? 1 : first.id === 'b' ? 0 : 0.5;
    match.remove(game);
    return { scoreA: options.firstA ? scoreA : 1 - scoreA, msA: options.firstA ? msA : msB, msB: options.firstA ? msB : msA };
  }
};
