// Domain-Duell für Knuddelzehn mit echten Würfen, Risiko und Sicherung.
'use strict';

const loader = require('../domain-loader');

module.exports = {
  id: 'knuddelzehn', title: 'Knuddelzehn',
  play: function (options) {
    const context = loader.create(options.random, ['core/HogAiLevels.js', 'games/knuddelzehn/domain/KnuddelzehnRules.js', 'games/knuddelzehn/domain/KnuddelzehnMatch.js', 'games/knuddelzehn/domain/KnuddelzehnComputer.js']), match = context.HOG.game.createKnuddelzehnMatch(options.random), computer = context.HOG.game.createKnuddelzehnComputer(), levels = options.firstA ? [options.levelA, options.levelB] : [options.levelB, options.levelA], game = match.start([{ id: 'a', nick: 'KI A', computer: true }, { id: 'b', nick: 'KI B', computer: true }]).game;
    let msA = 0, msB = 0, turns = 0;
    while (game.phase === 'active' && turns < 3000) {
      const player = game.players.find((entry) => entry.id === game.turn), level = player.id === 'a' ? levels[0] : levels[1];
      if (!player.dice.length) { const result = match.beginRoll(player.id); if (result.error) { throw new Error(result.error); } continue; }
      const opponent = game.players.find((entry) => entry !== player), started = options.now(), plan = computer.plan(player, match.rules, level, opponent), spent = options.elapsed(started), result = plan.bank ? match.bank(player.id, plan.indexes) : match.continueRisk(player.id, plan.indexes);
      if (result.error) { throw new Error(result.error); }
      if (player.id === 'a') { msA += spent; } else { msB += spent; }
      turns += 1;
    }
    if (game.phase !== 'finished') { throw new Error('Knuddelzehn-Duell überschritt das Zuglimit.'); }
    const first = game.ranking[0], scoreA = first.id === 'a' ? 1 : first.id === 'b' ? 0 : 0.5;
    match.remove(game);
    return { scoreA: options.firstA ? scoreA : 1 - scoreA, msA: options.firstA ? msA : msB, msB: options.firstA ? msB : msA };
  }
};
