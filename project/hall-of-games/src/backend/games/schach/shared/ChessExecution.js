// Führt einen Zug atomar aus und liefert ausschließlich legale Züge.
(function (root) {
  var chess = root.HogChessRules, P = chess.PIECES;
  function removeCastling(value, letters) { letters.split('').forEach(function (letter) { value = value.replace(letter, ''); }); return value; }
  function key(state) { var board = '', index, piece, letters = ' PNBRQK', ep = state.ep >= 0 ? chess.name(state.ep) : '-'; for (index = 0; index < 64; index += 1) { piece = state.board[index]; board += piece ? (piece > 0 ? letters.charAt(piece) : letters.charAt(-piece).toLowerCase()) : '.'; } return board + ' ' + state.turn + ' ' + (state.castling || '-') + ' ' + ep; }
  function apply(state, move, track) { var board = state.board, piece = board[move.from], captured = board[move.to], colour = chess.colour(piece), rank = Math.floor(move.from / 8), capturedAt = move.to, undo = chess.clone(state), promoted;
    if (!piece) { return null; } if (move.ep) { capturedAt = move.to + (colour === 'w' ? -8 : 8); captured = board[capturedAt]; board[capturedAt] = 0; }
    board[move.to] = piece; board[move.from] = 0;
    if (move.castle === 'K') { board[move.to - 1] = board[move.to + 1]; board[move.to + 1] = 0; }
    if (move.castle === 'Q') { board[move.to + 1] = board[move.to - 2]; board[move.to - 2] = 0; }
    if (move.promotion) { promoted = colour === 'w' ? move.promotion : -move.promotion; board[move.to] = promoted; }
    if (chess.type(piece) === P.KING) { state.castling = removeCastling(state.castling, colour === 'w' ? 'KQ' : 'kq'); }
    if (chess.type(piece) === P.ROOK) { if (move.from === 0) { state.castling = removeCastling(state.castling, 'Q'); } if (move.from === 7) { state.castling = removeCastling(state.castling, 'K'); } if (move.from === 56) { state.castling = removeCastling(state.castling, 'q'); } if (move.from === 63) { state.castling = removeCastling(state.castling, 'k'); } }
    if (captured && chess.type(captured) === P.ROOK) { if (capturedAt === 0) { state.castling = removeCastling(state.castling, 'Q'); } if (capturedAt === 7) { state.castling = removeCastling(state.castling, 'K'); } if (capturedAt === 56) { state.castling = removeCastling(state.castling, 'q'); } if (capturedAt === 63) { state.castling = removeCastling(state.castling, 'k'); } }
    state.ep = move.double ? move.from + (colour === 'w' ? 8 : -8) : -1; state.halfmove = chess.type(piece) === P.PAWN || captured ? 0 : state.halfmove + 1; if (colour === 'b') { state.fullmove += 1; } state.turn = colour === 'w' ? 'b' : 'w';
    if (track) { state.history.push({ move: Object.assign({}, move), undo: undo, captured: captured, capturedAt: capturedAt, key: key(state) }); state.positions[key(state)] = (state.positions[key(state)] || 0) + 1; }
    return state;
  }
  chess.positionKey = key;
  chess.legalMoves = function (state) { return chess.pseudoMoves(state).filter(function (move) { var next = chess.clone(state); apply(next, move, false); return !chess.inCheck(next, state.turn); }); };
  chess.apply = function (state, move) { var legal = chess.legalMoves(state).filter(function (entry) { return entry.from === move.from && entry.to === move.to && Number(entry.promotion || 0) === Number(move.promotion || 0); })[0]; return legal ? apply(state, legal, true) : null; };
  chess.applyUnchecked = apply;
  chess.undo = function (state) { var record = state.history.pop(); if (!record) { return false; } Object.keys(record.undo).forEach(function (name) { state[name] = record.undo[name]; }); return true; };
  if (typeof module === 'object') { module.exports = chess; }
}(typeof globalThis !== 'undefined' ? globalThis : this));
