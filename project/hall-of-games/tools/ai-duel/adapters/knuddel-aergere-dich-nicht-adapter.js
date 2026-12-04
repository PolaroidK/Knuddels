// Simuliert Würfe und Züge ausschließlich mit dem Domain-Match.
'use strict';

const loader = require('../domain-loader');

function api(random, scale) {
  const context = loader.create(random, [
    'core/HogAiLevels.js',
    'games/knuddel-aergere-dich-nicht/domain/KnuddelAergereDichNichtBoard.js',
    'games/knuddel-aergere-dich-nicht/domain/KnuddelAergereDichNichtPlacements.js',
    'games/knuddel-aergere-dich-nicht/domain/KnuddelAergereDichNichtEventLog.js',
    'games/knuddel-aergere-dich-nicht/domain/KnuddelAergereDichNichtSnapshot.js',
    'games/knuddel-aergere-dich-nicht/domain/KnuddelAergereDichNichtMatch.js',
    'games/knuddel-aergere-dich-nicht/domain/KnuddelAergereDichNichtComputer.js'
  ], scale);
  return { match: context.HOG.game.createKnuddelAergereDichNichtMatch(), computer: context.HOG.game.createKnuddelAergereDichNichtComputer() };
}

module.exports = {
  id: 'knuddel-aergere-dich-nicht', title: 'Knuddel ärgere dich nicht',
  play: function (options) {
    const duel = api(options.random, options.timeScale), levels = options.firstA ? [options.levelA, options.levelB] : [options.levelB, options.levelA], game = duel.match.start([{ id: 'a', nick: 'KI A', computer: true }, { id: 'b', nick: 'KI B', computer: true }]).game;
    let msA = 0, msB = 0, turns = 0;
    while (game.phase !== 'finished' && turns++ < 4000) {
      const entry = game.players[game.turnIndex], index = entry.id === 'a' ? 0 : 1, result = duel.match.roll(entry.id, Math.floor(options.random() * 6) + 1);
      if (result.error) { throw new Error(result.error); }
      if (game.phase === 'move') {
        const started = options.now(), token = duel.computer.choose(game, duel.match, levels[index]), spent = options.elapsed(started), moved = duel.match.move(entry.id, token && token.id);
        if (moved.error) { throw new Error(moved.error); }
        if (index === 0) { msA += spent; } else { msB += spent; }
      }
    }
    const raw = game.winner === 'a' ? 1 : game.winner === 'b' ? 0 : 0.5;
    duel.match.remove(game);
    return { scoreA: options.firstA ? raw : 1 - raw, msA: options.firstA ? msA : msB, msB: options.firstA ? msB : msA };
  }
};
