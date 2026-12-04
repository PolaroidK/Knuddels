// Reine Brettregeln, Kartentausch und beide Siegwege; ohne Transport oder Plattformzugriffe.
HOG.game.createMeisterRules = function (cards) {
  function side(seat) { return seat === 0 ? 1 : -1; }
  function initial() { var board = Array(25).fill(0); for (var x = 0; x < 5; x += 1) { board[x] = x === 2 ? -2 : -1; board[20+x] = x === 2 ? 2 : 1; } return board; }
  function moves(position) {
    var result = [], seat = position.turnSeat, sign = side(seat);
    position.hands[seat].forEach(function (id) {
      position.board.forEach(function (piece, from) {
        if (piece * sign <= 0) { return; }
        cards.get(id).steps.forEach(function (step) {
          var x = from % 5 + step[0] * sign, y = Math.floor(from / 5) + step[1] * sign, to = y * 5 + x;
          if (x >= 0 && x < 5 && y >= 0 && y < 5 && position.board[to] * sign <= 0) { result.push({ card: id, from: from, to: to }); }
        });
      });
    });
    return result;
  }
  function actions(position) { var legal = moves(position); return legal.length ? legal : position.hands[position.turnSeat].map(function (card) { return { card: card, from: null, to: null }; }); }
  function apply(position, action) {
    var next = { board: position.board.slice(), hands: position.hands.map(function (hand) { return hand.slice(); }), exchange: position.exchange, turnSeat: 1-position.turnSeat, winnerSeat: null, reason: '' };
    var seat = position.turnSeat, slot = next.hands[seat].indexOf(action.card), piece = action.from === null ? 0 : next.board[action.from], captured = action.to === null ? 0 : next.board[action.to];
    next.hands[seat][slot] = next.exchange; next.exchange = action.card;
    if (action.from !== null) {
      next.board[action.from] = 0; next.board[action.to] = piece;
      if (Math.abs(captured) === 2) { next.winnerSeat = seat; next.reason = 'Der gegnerische Meister wurde geschlagen.'; }
      else if (Math.abs(piece) === 2 && action.to === (seat === 0 ? 2 : 22)) { next.winnerSeat = seat; next.reason = 'Der Meister hat den gegnerischen Tempel erreicht.'; }
    }
    return next;
  }
  return { initial: initial, side: side, moves: moves, actions: actions, apply: apply };
};
