// Ordnet jeder Figur eine eigene Zielmulde zu, damit auch die zehnte Figur ankommt.
HOG.game.createHalmaGoalDistance = function (geometry) {
  var counts = [0], mask;
  for (mask = 1; mask < 1024; mask += 1) { counts[mask] = counts[mask >> 1] + (mask & 1); }
  return function (game, player) {
    var own = game.pieces.filter(function (piece) { return piece.owner === player.id; });
    var target = geometry.camps(geometry.opposite(player.seat)), prepared = {};
    function prepare(token) {
      var others = own.filter(function (piece) { return piece.id !== token; }), costs = [0], subset, column, row, best, previous;
      for (subset = 1; subset < 1023; subset += 1) {
        row = counts[subset] - 1; best = Infinity;
        for (column = 0; column < 10; column += 1) {
          if (!(subset & (1 << column))) { continue; }
          previous = subset ^ (1 << column);
          best = Math.min(best, costs[previous] + geometry.distance(others[row].position, target[column]));
        }
        costs[subset] = best;
      }
      return target.map(function (cell, index) { return costs[1023 ^ (1 << index)]; });
    }
    return function (token, position) {
      var rest = prepared[token] || (prepared[token] = prepare(token));
      return target.reduce(function (best, cell, index) { return Math.min(best, rest[index] + geometry.distance(position, cell)); }, Infinity);
    };
  };
};
