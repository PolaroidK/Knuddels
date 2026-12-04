// Domain-Duell für Knuddel-Dame einschließlich Pflichtschlagketten.
'use strict';

const loader = require('../domain-loader');

function api(random, scale) {
  const context = loader.create(random, ['core/HogAiLevels.js', 'core/HogBoardSearch.js', 'games/dame/domain/DameBoard.js', 'games/dame/domain/DameSnapshot.js', 'games/dame/domain/DameMatch.js', 'games/dame/domain/DameComputer.js'], scale), profile = context.HOG.core.aiLevels.profile;
  context.HOG.core.aiLevels.profile = (level) => { const result = profile(level); result.timeBudgetMs = Math.max(1, result.timeBudgetMs * scale); return result; };
  const board = context.HOG.game.createDameBoard();
  return { match: context.HOG.game.createDameMatch(board), computer: context.HOG.game.createDameComputer(board) };
}

module.exports = {
  id: 'dame', title: 'Knuddel-Dame',
  play: function (options) {
    const duel = api(options.random, options.timeScale), levels = options.firstA ? [options.levelA, options.levelB] : [options.levelB, options.levelA], game = duel.match.start([{ id: 'a', nick: 'KI A', computer: true, colour: 'red' }, { id: 'b', nick: 'KI B', computer: true, colour: 'blue' }]).game;
    let msA = 0, msB = 0;
    while (game.phase === 'active') {
      const player = game.players.find((entry) => entry.id === game.turn), level = player.id === 'a' ? levels[0] : levels[1], started = options.now(), move = duel.computer.choose(game, player, level), spent = options.elapsed(started), result = duel.match.move(player.id, move.from, move.to);
      if (result.error) { throw new Error(result.error); }
      if (player.id === 'a') { msA += spent; } else { msB += spent; }
    }
    const scoreA = game.winner === 'a' ? 1 : game.winner === 'b' ? 0 : 0.5;
    duel.match.remove(game);
    return { scoreA: options.firstA ? scoreA : 1 - scoreA, msA: options.firstA ? msA : msB, msB: options.firstA ? msB : msA };
  }
};
