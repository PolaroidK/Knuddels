// Verwaltet ausschließlich das Minenfeld, Aufdeckungen und Markierungen.
HOG.game.createKnuddelminenBoard = function (random) {
  random = random || ((HOG.core && HOG.core.random && HOG.core.random.next) || function () { return 0.5; });
  function neighbours(width, height, index) {
    var row = Math.floor(index / width), column = index % width, result = [], y, x;
    for (y = row - 1; y <= row + 1; y += 1) {
      for (x = column - 1; x <= column + 1; x += 1) {
        if (x >= 0 && x < width && y >= 0 && y < height && (x !== column || y !== row)) { result.push(y * width + x); }
      }
    }
    return result;
  }
  function create(width, height, mines, safeIndex) {
    var cells = [], safe = [safeIndex].concat(neighbours(width, height, safeIndex)), candidates = [], index, pick;
    for (index = 0; index < width * height; index += 1) {
      cells[index] = { mine: false, revealed: false, flagged: false, adjacent: 0 };
      if (safe.indexOf(index) === -1) { candidates.push(index); }
    }
    for (index = 0; index < mines && candidates.length; index += 1) {
      pick = Math.floor(random() * candidates.length);
      cells[candidates.splice(pick, 1)[0]].mine = true;
    }
    cells.forEach(function (cell, position) {
      if (!cell.mine) { cell.adjacent = neighbours(width, height, position).filter(function (near) { return cells[near].mine; }).length; }
    });
    return { width: width, height: height, mines: mines, cells: cells, safeCount: width * height - mines };
  }
  function reveal(board, start) {
    var queue = [start], changed = 0, exploded = false, index, cell;
    cell = board.cells[start];
    if (cell && !cell.mine && !cell.adjacent) { queue = queue.concat(neighbours(board.width, board.height, start)); }
    while (queue.length) {
      index = queue.shift(); cell = board.cells[index];
      if (!cell || cell.revealed || cell.flagged) { continue; }
      cell.revealed = true;
      if (cell.mine) { exploded = true; break; }
      changed += 1;
    }
    return { changed: changed, exploded: exploded };
  }
  function toggleFlag(board, index) {
    var cell = board && board.cells[index];
    if (!cell || cell.revealed) { return false; }
    cell.flagged = !cell.flagged;
    return true;
  }
  function projection(board, revealMines) {
    // Nur sichtbare Werte übertragen; auch 12 × 12 Felder bleiben unter der Versandgrenze.
    return board.cells.map(function (cell) {
      var visible = {};
      if (cell.revealed) { visible.revealed = true; visible.adjacent = cell.adjacent; }
      if (cell.flagged) { visible.flagged = true; }
      if (revealMines && cell.mine) { visible.mine = true; }
      return visible;
    });
  }
  return { create: create, reveal: reveal, toggleFlag: toggleFlag, projection: projection };
};
