// Halma-Partien können sehr lang werden; der Adapter wertet nur reguläre,
// abgeschlossene Partien und meldet ein Zuglimit als Remis.
'use strict';

const loader = require('../domain-loader');

function api(random, scale) {
  const context = loader.create(random, [
    'core/HogAiLevels.js', 'games/halma/domain/HalmaGeometry.js',
    'games/halma/domain/HalmaMoves.js', 'games/halma/domain/HalmaComputer.js',
    'games/halma/domain/HalmaMatch.js'
  ], scale), geometry = context.HOG.game.createHalmaGeometry(), moves = context.HOG.game.createHalmaMoves(geometry), computer = context.HOG.game.createHalmaComputer(geometry, moves);
  return { match: context.HOG.game.createHalmaMatch(geometry, moves, computer), computer };
}

module.exports = {
  id: 'halma', title: 'Halma',
  play: function (options) {
    const duel = api(options.random, options.timeScale), order = options.firstA ? ['a', 'b'] : ['b', 'a'], levels = { a: options.levelA, b: options.levelB }, game = duel.match.start(order.map((id) => ({ id, nick: id === 'a' ? 'KI A' : 'KI B', computer: true, strength: levels[id] }))).game;
    let msA = 0, msB = 0, turns = 0;
    while (game.phase === 'active' && turns++ < 1600) {
      const entry = game.players[game.turnIndex], legal = duel.match.available(game, entry), started = options.now(), move = duel.computer.choose(game, legal, entry), spent = options.elapsed(started), result = move && duel.match.move(entry.id, move.token, move.to);
      if (!move || result.error) { throw new Error((result && result.error) || 'Halmacomputer lieferte keinen Zug.'); }
      if (entry.id === 'a') { msA += spent; } else { msB += spent; }
    }
    const raw = game.winner === 'a' ? 1 : game.winner === 'b' ? 0 : 0.5;
    duel.match.remove(game);
    return { scoreA: raw, msA, msB };
  }
};
