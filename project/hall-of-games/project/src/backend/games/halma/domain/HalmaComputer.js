// Bewertet Fortschritt und blockierende Sprungketten, ohne Halma-Regeln zu duplizieren.
HOG.game.createHalmaComputer = function (geometry, moveRules) {
  function targetDistance(position, target) { return target.reduce(function (best, cell) { return Math.min(best, geometry.distance(position, cell)); }, Infinity); }
  function laggardPenalty(pieces, owner, target) { return pieces.filter(function (piece) { return piece.owner === owner; }).reduce(function (sum, piece) { return sum + targetDistance(piece.position, target); }, 0); }
  function after(game, choice) { return game.pieces.map(function (piece) { return { id: piece.id, owner: piece.owner, position: piece.id === choice.token ? choice.to : piece.position }; }); }
  function opponentThreat(game, pieces, player) { var opponent = game.players.filter(function (entry) { return entry.id !== player.id; })[0], options, best = 0; if (!opponent || !moveRules) { return 0; } options = moveRules.all(pieces, opponent.id); options.forEach(function (entry) { entry.routes.forEach(function (route) { best = Math.max(best, route.path.length); }); }); return best; }
  return { choose: function (game, moves, player) {
    var distance = HOG.game.createHalmaGoalDistance(geometry)(game, player), target = geometry.camps(geometry.opposite(player.seat)), level = HOG.core.aiLevels.normalize(player.level), best = null;
    moves.forEach(function (entry) { entry.routes.forEach(function (route) { var pieces = after(game, { token: entry.token, to: route.to }), score = distance(entry.token, entry.from) - distance(entry.token, route.to) + Math.min(3, route.path.length) * 0.03; score -= game.events.filter(function (event) { return event.token === entry.token && event.from === route.to; }).length * 0.4; if (level !== 'easy') { score -= laggardPenalty(pieces, player.id, target) * 0.035; } if (level === 'hard' && game.players.length === 2) { score -= opponentThreat(game, pieces, player) * 1.4; } if (!best || score > best.score) { best = { token: entry.token, to: route.to, score: score }; } }); });
    if (level === 'easy' && best && (((HOG.core && HOG.core.random && HOG.core.random.next) || function () { return 0.5; }))() < HOG.core.aiLevels.profile(level).mistakeRate) { var all = []; moves.forEach(function (entry) { entry.routes.forEach(function (route) { all.push({ token: entry.token, to: route.to }); }); }); return all[Math.floor((((HOG.core && HOG.core.random && HOG.core.random.next) || function () { return 0.5; }))() * all.length)]; }
    return best;
  } };
};
