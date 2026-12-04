// Erzeugt pseudo-legale Schachzüge und prüft angegriffene Felder.
(function (root) {
  var chess = root.HogChessRules, P = chess.PIECES;
  function on(file, rank) { return file >= 0 && file < 8 && rank >= 0 && rank < 8; }
  function add(result, from, to, extra) { result.push(Object.assign({ from: from, to: to, promotion: 0 }, extra || {})); }
  function attacks(state, target, by) {
    var board = state.board, file = target % 8, rank = Math.floor(target / 8), pawnRank = rank - (by === 'w' ? 1 : -1), pawn, jumps, rays, i, step, f, r, piece;
    for (pawn = -1; pawn <= 1; pawn += 2) { if (on(file + pawn, pawnRank) && board[chess.square(file + pawn, pawnRank)] === (by === 'w' ? P.PAWN : -P.PAWN)) { return true; } }
    jumps = [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]];
    for (i = 0; i < jumps.length; i += 1) { f = file + jumps[i][0]; r = rank + jumps[i][1]; if (on(f, r) && board[chess.square(f, r)] === (by === 'w' ? P.KNIGHT : -P.KNIGHT)) { return true; } }
    rays = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]];
    for (i = 0; i < rays.length; i += 1) { for (step = 1; step < 8; step += 1) { f = file + rays[i][0] * step; r = rank + rays[i][1] * step; if (!on(f, r)) { break; } piece = board[chess.square(f, r)]; if (!piece) { continue; } if (chess.colour(piece) === by && (chess.type(piece) === P.QUEEN || (i < 4 && chess.type(piece) === P.ROOK) || (i >= 4 && chess.type(piece) === P.BISHOP) || (step === 1 && chess.type(piece) === P.KING))) { return true; } break; } }
    return false;
  }
  function pushes(state, from, file, rank, delta, result) { var board = state.board, piece = board[from], colour = chess.colour(piece), to, nextRank, promotion, enemy = colour === 'w' ? 'b' : 'w', captures = [-1, 1], i, f;
    nextRank = rank + delta; to = chess.square(file, nextRank); if (on(file, nextRank) && !board[to]) { promotion = nextRank === 0 || nextRank === 7; if (promotion) { [P.QUEEN,P.ROOK,P.BISHOP,P.KNIGHT].forEach(function (value) { add(result, from, to, { promotion: value }); }); } else { add(result, from, to); if (rank === (colour === 'w' ? 1 : 6) && !board[chess.square(file, rank + delta * 2)]) { add(result, from, chess.square(file, rank + delta * 2), { double: true }); } } }
    for (i = 0; i < captures.length; i += 1) { f = file + captures[i]; if (!on(f, nextRank)) { continue; } to = chess.square(f, nextRank); if ((board[to] && chess.colour(board[to]) === enemy) || to === state.ep) { promotion = nextRank === 0 || nextRank === 7; if (promotion) { [P.QUEEN,P.ROOK,P.BISHOP,P.KNIGHT].forEach(function (value) { add(result, from, to, { promotion: value, ep: to === state.ep }); }); } else { add(result, from, to, { ep: to === state.ep }); } } }
  }
  function leapers(state, from, file, rank, offsets, result) { var own = chess.colour(state.board[from]); offsets.forEach(function (offset) { var f = file + offset[0], r = rank + offset[1], to; if (!on(f, r)) { return; } to = chess.square(f, r); if (chess.colour(state.board[to]) !== own) { add(result, from, to); } }); }
  function sliders(state, from, file, rank, directions, result) { var own = chess.colour(state.board[from]); directions.forEach(function (direction) { var f = file + direction[0], r = rank + direction[1], to; while (on(f, r)) { to = chess.square(f, r); if (chess.colour(state.board[to]) === own) { break; } add(result, from, to); if (state.board[to]) { break; } f += direction[0]; r += direction[1]; } }); }
  function castles(state, from, colour, result) { var rank = colour === 'w' ? 0 : 7, enemy = colour === 'w' ? 'b' : 'w', key = colour === 'w' ? ['K','Q'] : ['k','q'], board = state.board;
    if (from !== chess.square(4, rank) || attacks(state, from, enemy)) { return; }
    if (state.castling.indexOf(key[0]) >= 0 && !board[chess.square(5,rank)] && !board[chess.square(6,rank)] && board[chess.square(7,rank)] === (colour === 'w' ? P.ROOK : -P.ROOK) && !attacks(state,chess.square(5,rank),enemy) && !attacks(state,chess.square(6,rank),enemy)) { add(result, from, chess.square(6,rank), { castle: 'K' }); }
    if (state.castling.indexOf(key[1]) >= 0 && !board[chess.square(1,rank)] && !board[chess.square(2,rank)] && !board[chess.square(3,rank)] && board[chess.square(0,rank)] === (colour === 'w' ? P.ROOK : -P.ROOK) && !attacks(state,chess.square(3,rank),enemy) && !attacks(state,chess.square(2,rank),enemy)) { add(result, from, chess.square(2,rank), { castle: 'Q' }); }
  }
  chess.pseudoMoves = function (state) { var result = [], board = state.board, own = state.turn, from, piece, file, rank, type; for (from = 0; from < 64; from += 1) { piece = board[from]; if (!piece || chess.colour(piece) !== own) { continue; } file = from % 8; rank = Math.floor(from / 8); type = chess.type(piece); if (type === P.PAWN) { pushes(state, from, file, rank, own === 'w' ? 1 : -1, result); } else if (type === P.KNIGHT) { leapers(state, from, file, rank, [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]], result); } else if (type === P.BISHOP || type === P.QUEEN) { sliders(state, from, file, rank, [[1,1],[1,-1],[-1,1],[-1,-1]], result); if (type === P.BISHOP) { continue; } sliders(state, from, file, rank, [[1,0],[-1,0],[0,1],[0,-1]], result); } else if (type === P.ROOK) { sliders(state, from, file, rank, [[1,0],[-1,0],[0,1],[0,-1]], result); } else { leapers(state, from, file, rank, [[1,1],[1,0],[1,-1],[0,1],[0,-1],[-1,1],[-1,0],[-1,-1]], result); castles(state, from, own, result); } } return result; };
  chess.attacked = attacks; chess.inCheck = function (state, colour) { var king = state.board.indexOf(colour === 'w' ? P.KING : -P.KING); return king >= 0 && attacks(state, king, colour === 'w' ? 'b' : 'w'); };
  if (typeof module === 'object') { module.exports = chess; }
}(typeof globalThis !== 'undefined' ? globalThis : this));
