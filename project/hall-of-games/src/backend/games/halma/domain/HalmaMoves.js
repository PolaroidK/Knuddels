// Ermittelt Schritte und vollständige Sprungketten ohne eine Figur zu schlagen.
HOG.game.createHalmaMoves = function (geometry) {
  function occupied(pieces, skip) { var map = {}; pieces.forEach(function (piece) { if (piece.position !== skip) { map[piece.position] = piece.id; } }); return map; }
  function jumpRoutes(geometry, from, spaces) {
    var found = {}, queue = [{ at: from, path: [] }], routes = [], current, middle, landing, nextPath;
    found[from] = true;
    while (queue.length) {
      current = queue.shift();
      geometry.neighbours(current.at).forEach(function (neighbour) {
        middle = neighbour.id; landing = geometry.landing(current.at, middle);
        if (!landing || !spaces[middle] || spaces[landing.id] || found[landing.id]) { return; }
        found[landing.id] = true; nextPath = current.path.concat(landing.id); routes.push({ to: landing.id, path: nextPath }); queue.push({ at: landing.id, path: nextPath });
      });
    }
    return routes;
  }
  return {
    forPiece: function (pieces, piece) {
      if (!piece || !geometry.has(piece.position)) { return []; }
      var spaces = occupied(pieces, piece.position), steps;
      steps = geometry.neighbours(piece.position).filter(function (cell) { return !spaces[cell.id]; }).map(function (cell) { return { to: cell.id, path: [cell.id] }; });
      return steps.concat(jumpRoutes(geometry, piece.position, spaces));
    },
    all: function (pieces, owner) { return pieces.filter(function (piece) { return piece.owner === owner; }).map(function (piece) { return { token: piece.id, from: piece.position, routes: this.forPiece(pieces, piece) }; }, this).filter(function (entry) { return entry.routes.length; }); }
  };
};
