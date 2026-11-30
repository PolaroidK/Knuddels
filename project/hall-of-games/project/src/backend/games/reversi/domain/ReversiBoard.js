// Enthält ausschließlich die Brettregeln von Knuddelversi.
HOG.game.createReversiBoard = function () {
  var SIZE = 8, DIRECTIONS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  function inside(row, column) { return row >= 0 && row < SIZE && column >= 0 && column < SIZE; }
  function other(token) { return token === 1 ? 2 : 1; }
  function create() {
    var board = [], row, column;
    for (row = 0; row < SIZE; row += 1) { board[row] = []; for (column = 0; column < SIZE; column += 1) { board[row][column] = 0; } }
    board[3][3] = 2; board[3][4] = 1; board[4][3] = 1; board[4][4] = 2;
    return board;
  }
  function captured(board, row, column, token, direction) {
    var flips = [], y = row + direction[0], x = column + direction[1], opponent = other(token);
    while (inside(y, x) && board[y][x] === opponent) { flips.push({ row: y, column: x }); y += direction[0]; x += direction[1]; }
    return flips.length && inside(y, x) && board[y][x] === token ? flips : [];
  }
  function flips(board, row, column, token) {
    var found = [];
    if (!inside(row, column) || board[row][column]) { return found; }
    DIRECTIONS.forEach(function (direction) { found = found.concat(captured(board, row, column, token, direction)); });
    return found;
  }
  function moves(board, token) {
    var found = [], row, column, capturedTiles;
    for (row = 0; row < SIZE; row += 1) { for (column = 0; column < SIZE; column += 1) { capturedTiles = flips(board, row, column, token); if (capturedTiles.length) { found.push({ row: row, column: column, flips: capturedTiles.length }); } } }
    return found;
  }
  return {
    create: create,
    moves: moves,
    apply: function (board, row, column, token) {
      var capturedTiles = flips(board, row, column, token);
      if (!capturedTiles.length) { return null; }
      board[row][column] = token; capturedTiles.forEach(function (tile) { board[tile.row][tile.column] = token; });
      return capturedTiles;
    },
    score: function (board, token) { return board.reduce(function (total, row) { return total + row.filter(function (entry) { return entry === token; }).length; }, 0); },
    other: other,
    size: SIZE
  };
};
