// Projiziert das Brett ohne wiederholte Figurenmetadaten oder unbenutzte Vorschaupfade.
HOG.game.createHalmaSnapshot = function (geometry, moves) {
  var cells = geometry.cells().map(function (cell) { return cell.id; }).sort(), cellIndex = {};
  cells.forEach(function (cell, index) { cellIndex[cell] = index; });
  return function (game, viewer, notice) {
    var viewerIndex = -1, pieceIndex = {}, active = game.players[game.turnIndex];
    game.pieces.forEach(function (piece, index) { pieceIndex[piece.id] = index; });
    var players = game.players.map(function (player, index) {
      var target = geometry.camps(geometry.opposite(player.seat));
      if (player.id === String(viewer)) { viewerIndex = index; }
      return { id: player.id, nick: player.nick, colour: player.colour, seat: player.seat, computer: player.computer,
        target: game.pieces.filter(function (piece) { return piece.owner === player.id && target.indexOf(piece.position) >= 0; }).length };
    });
    return {
      format: 'halma-positions-v1', id: game.id, phase: game.phase, notice: notice || game.notice,
      viewer: viewerIndex, turnPlayer: game.turnIndex, turn: active.id === String(viewer) ? 'you' : 'opponent', turnDeadline: game.turnDeadline || null,
      players: players, positions: game.pieces.map(function (piece) { return cellIndex[piece.position]; }),
      moves: viewerIndex >= 0 && active.id === String(viewer) && game.phase === 'active' ? moves.all(game.pieces, active.id).map(function (entry) {
        return { piece: pieceIndex[entry.token], targets: entry.routes.map(function (route) { return cellIndex[route.to]; }) };
      }) : [],
      events: game.events.map(function (event) {
        if (event.type !== 'move') { return { seq: event.seq, type: event.type }; }
        return { seq: event.seq, type: 'move', piece: pieceIndex[event.token], from: cellIndex[event.from], path: event.path.map(function (cell) { return cellIndex[cell]; }) };
      }),
      eventSeq: game.eventSeq, winner: game.winner === String(viewer) ? 'you' : game.winner ? 'opponent' : null,
      winnerPlayer: game.players.map(function (player) { return player.id; }).indexOf(game.winner)
    };
  };
};
