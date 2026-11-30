// Beschreibt ausschließlich das 8-mal-8-Brett und die Zugregeln von Knuddel-Dame.
HOG.game.createDameBoard = function () {
  var SIZE = 8, DIAGONALS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  function row(square) { return Math.floor(square / SIZE); }
  function column(square) { return square % SIZE; }
  function square(y, x) { return y * SIZE + x; }
  function inside(y, x) { return y >= 0 && y < SIZE && x >= 0 && x < SIZE; }
  function side(piece) { return piece > 0 ? 1 : -1; }
  function own(piece, player) { return piece && side(piece) === player; }
  function king(piece) { return Math.abs(piece) === 2; }
  function forward(piece) { return side(piece) === 1 ? -1 : 1; }
  function directions(piece, captures) { return king(piece) || captures ? DIAGONALS : DIAGONALS.filter(function (entry) { return entry[0] === forward(piece); }); }
  function steps(board, from) {
    var piece = board[from], found = [];
    directions(piece, false).forEach(function (direction) {
      var y = row(from) + direction[0], x = column(from) + direction[1];
      if (inside(y, x) && !board[square(y, x)]) { found.push({ from: from, to: square(y, x), capture: null }); }
    });
    return found;
  }
  function jumps(board, from) {
    var piece = board[from], found = [];
    directions(piece, true).forEach(function (direction) {
      var middleY = row(from) + direction[0], middleX = column(from) + direction[1], y = row(from) + direction[0] * 2, x = column(from) + direction[1] * 2, middle;
      if (!inside(y, x) || !inside(middleY, middleX)) { return; }
      middle = board[square(middleY, middleX)];
      if (middle && !own(middle, side(piece)) && !board[square(y, x)]) { found.push({ from: from, to: square(y, x), capture: square(middleY, middleX) }); }
    });
    return found;
  }
  function legal(board, player, forcedFrom) {
    var captures = [], moves = [], from;
    if (Number.isInteger(forcedFrom)) { return jumps(board, forcedFrom); }
    for (from = 0; from < 64; from += 1) { if (own(board[from], player)) { captures = captures.concat(jumps(board, from)); } }
    if (captures.length) { return captures; }
    for (from = 0; from < 64; from += 1) { if (own(board[from], player)) { moves = moves.concat(steps(board, from)); } }
    return moves;
  }
  function create() {
    var board = [], y, x;
    for (y = 0; y < SIZE; y += 1) { for (x = 0; x < SIZE; x += 1) { board[square(y, x)] = y < 3 && (y + x + 1) % 2 ? -1 : y > 4 && (y + x + 1) % 2 ? 1 : 0; } }
    return board;
  }
  function promote(board, at) {
    var piece = board[at];
    if (piece === 1 && row(at) === 0) { board[at] = 2; return true; }
    if (piece === -1 && row(at) === SIZE - 1) { board[at] = -2; return true; }
    return false;
  }
  return { create: create, legal: legal, jumps: jumps, promote: promote, count: function (board, player) { return board.filter(function (piece) { return own(piece, player); }).length; }, name: function (at) { return String.fromCharCode(65 + column(at)) + (SIZE - row(at)); } };
};
