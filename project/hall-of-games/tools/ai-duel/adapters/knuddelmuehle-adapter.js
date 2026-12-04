// Mühle-Duelle verwenden die produktive Geometrie, Matchregeln und Computerplanung.
'use strict';

const loader = require('../domain-loader');

function api(random, scale) {
  const context = loader.create(random, [
    'games/knuddelmuehle/domain/KnuddelmuehleGeometry.js',
    'games/knuddelmuehle/domain/KnuddelmuehleSnapshot.js',
    'games/knuddelmuehle/domain/KnuddelmuehleMatch.js',
    'games/knuddelmuehle/domain/KnuddelmuehleComputer.js'
  ], scale);
  return { match: context.HOG.game.createKnuddelmuehleMatch(), computer: context.HOG.game.createKnuddelmuehleComputer() };
}

module.exports = {
  id: 'knuddelmuehle', title: 'Knuddelmühle',
  play: function (options) {
    const duel = api(options.random, options.timeScale), names = options.firstA ? ['a', 'b'] : ['b', 'a'], levels = { a: options.levelA, b: options.levelB }, game = duel.match.start([{ id: names[0], nick: 'KI A', computer: true }, { id: names[1], nick: 'KI B', computer: true }]).game;
    let msA = 0, msB = 0;
    while (game.phase === 'active') {
      const id = game.turn, started = options.now(), plan = duel.computer.plan(game, levels[id], id), spent = options.elapsed(started), result = plan.action.type === 'place' ? duel.match.place(id, plan.action.point) : duel.match.move(id, plan.action.from, plan.action.to);
      if (result.error) { throw new Error(result.error); }
      if (plan.removal !== null && game.phase === 'active') {
        const capture = duel.match.capture(id, plan.removal);
        if (capture.error) { throw new Error(capture.error); }
      }
      if (id === 'a') { msA += spent; } else { msB += spent; }
    }
    const raw = game.winner === 'a' ? 1 : game.winner === 'b' ? 0 : 0.5;
    duel.match.remove(game);
    return { scoreA: raw, msA: msA, msB: msB };
  }
};
