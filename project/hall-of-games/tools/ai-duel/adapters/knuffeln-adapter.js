// Spielt vollständige Knuffeln-Wertungsblöcke über Match, Regeln und Computer.
'use strict';

const loader = require('../domain-loader');

function api(random, scale) {
  const context = loader.create(random, ['core/HogAiLevels.js', 'games/knuffeln/domain/KnuffelnRules.js', 'games/knuffeln/domain/KnuffelnMatch.js', 'games/knuffeln/domain/KnuffelnComputer.js'], scale);
  const rules = context.HOG.game.createKnuffelnRules();
  return { match: context.HOG.game.createKnuffelnMatch(random), computer: context.HOG.game.createKnuffelnComputer(rules) };
}

module.exports = {
  id: 'knuffeln', title: 'Knuffeln',
  play: function (options) {
    const duel = api(options.random, options.timeScale), levels = options.firstA ? [options.levelA, options.levelB] : [options.levelB, options.levelA], game = duel.match.start([{ id: 'a', nick: 'KI A', computer: true, level: levels[0] }, { id: 'b', nick: 'KI B', computer: true, level: levels[1] }]).game;
    let msA = 0, msB = 0;
    while (game.phase === 'active') {
      const id = game.turn, index = id === 'a' ? 0 : 1;
      if (!game.rolls) { duel.match.roll(id, []); }
      while (game.rolls < 3) {
        const view = duel.match.snapshot(game, id), started = options.now(), held = duel.computer.chooseKeep(view, levels[index]), spent = options.elapsed(started);
        if (index === 0) { msA += spent; } else { msB += spent; }
        duel.match.roll(id, held);
      }
      const view = duel.match.snapshot(game, id), started = options.now(), category = duel.computer.chooseCategory(view, levels[index]), spent = options.elapsed(started), result = duel.match.score(id, category);
      if (result.error) { throw new Error(result.error); }
      if (index === 0) { msA += spent; } else { msB += spent; }
    }
    const pointsA = game.ranking.find((entry) => entry.id === 'a').total, pointsB = game.ranking.find((entry) => entry.id === 'b').total, raw = pointsA > pointsB ? 1 : pointsA < pointsB ? 0 : 0.5;
    duel.match.remove(game);
    return { scoreA: options.firstA ? raw : 1 - raw, msA: options.firstA ? msA : msB, msB: options.firstA ? msB : msA };
  }
};
