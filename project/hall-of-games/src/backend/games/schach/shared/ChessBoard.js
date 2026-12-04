// Beschreibt ausschließlich Schachbrett, Figuren und FEN-Grundzustand.
(function (root) {
  var chess = root.HogChessRules = root.HogChessRules || {}, files = 'abcdefgh', types = { p: 1, n: 2, b: 3, r: 4, q: 5, k: 6 };
  function square(file, rank) { return rank * 8 + file; }
  function name(index) { return files.charAt(index % 8) + (Math.floor(index / 8) + 1); }
  function index(value) { var file = files.indexOf(String(value).charAt(0)), rank = Number(String(value).charAt(1)) - 1; return file < 0 || rank < 0 || rank > 7 ? -1 : square(file, rank); }
  function colour(piece) { return piece > 0 ? 'w' : piece < 0 ? 'b' : null; }
  function type(piece) { return Math.abs(piece); }
  function piece(letter) { var value = types[String(letter).toLowerCase()] || 0; return letter === String(letter).toUpperCase() ? value : -value; }
  function clone(state) { return { board: state.board.slice(), turn: state.turn, castling: state.castling, ep: state.ep, halfmove: state.halfmove, fullmove: state.fullmove, history: (state.history || []).slice(), positions: Object.assign({}, state.positions || {}) }; }
  function create(fen) {
    var parts = (fen || chess.START_FEN).split(/\s+/), board = Array(64).fill(0), rows = parts[0].split('/'), rank, file, row, char, count, state;
    if (rows.length !== 8) { throw new Error('Ungültiges FEN.'); }
    for (rank = 7; rank >= 0; rank -= 1) { row = rows[7 - rank]; file = 0; for (count = 0; count < row.length; count += 1) { char = row.charAt(count); if (/\d/.test(char)) { file += Number(char); } else { board[square(file, rank)] = piece(char); file += 1; } } if (file !== 8) { throw new Error('Ungültiges FEN.'); } }
    state = { board: board, turn: parts[1] === 'b' ? 'b' : 'w', castling: parts[2] && parts[2] !== '-' ? parts[2] : '', ep: parts[3] && parts[3] !== '-' ? index(parts[3]) : -1, halfmove: Number(parts[4]) || 0, fullmove: Number(parts[5]) || 1, history: [], positions: {} };
    state.positions[chess.positionKey ? chess.positionKey(state) : parts.slice(0, 4).join(' ')] = 1; return state;
  }
  chess.START_FEN = 'rn1qkbnr/pppbpppp/8/3p4/8/1PPPPPPP/RNBQKBNR w KQkq - 0 1'.replace('rn1qkbnr/pppbpppp/8/3p4/8/1PPPPPPP/RNBQKBNR', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR');
  chess.PIECES = { PAWN: 1, KNIGHT: 2, BISHOP: 3, ROOK: 4, QUEEN: 5, KING: 6 };
  chess.square = square; chess.name = name; chess.index = index; chess.colour = colour; chess.type = type; chess.piece = piece; chess.clone = clone; chess.create = create;
  if (typeof HOG !== 'undefined') { HOG.game = HOG.game || {}; HOG.game.ChessRules = chess; }
  if (typeof module === 'object') { module.exports = chess; }
}(typeof globalThis !== 'undefined' ? globalThis : this));
