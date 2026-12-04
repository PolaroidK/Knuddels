// Beide Kartenhände sind offen. Jede Person erhält legale Aktionen ausschließlich für ihren Zug.
HOG.game.createMeisterSnapshot = function (rules) {
  return function (game, playerId, notice) {
    var seat = game.players[0].id === String(playerId) ? 0 : 1;
    function player(index) { var p = game.players[index]; return { id: p.id, nick: p.nick, colour: p.colour, side: rules.side(index), seat: index, computer: p.computer }; }
    return { id: game.id, phase: game.phase, player: player(seat), opponent: player(1-seat),
      board: game.board.slice(), hands: game.hands.map(function (hand) { return hand.slice(); }), exchange: game.exchange,
      turn: game.turnSeat === seat ? 'you' : 'opponent', turnSeat: game.turnSeat, ply: game.ply,
      legal: game.phase === 'active' && game.turnSeat === seat ? rules.actions(game) : [],
      winner: game.winner === null ? null : game.winner === String(playerId) ? 'you' : 'opponent', reason: game.reason,
      notice: notice || '', turnDeadline: game.turnDeadline || null, eventSeq: game.eventSeq, events: game.events.slice(-8) };
  };
};
