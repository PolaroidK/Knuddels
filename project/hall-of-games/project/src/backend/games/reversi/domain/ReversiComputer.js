// Sucht für Knuddelversi nur in regelkonform erzeugten Brettfolgen.
HOG.game.createReversiComputer = function (boardRules) {
  var WEIGHTS = [[120,-25,20,5,5,20,-25,120],[-25,-45,-1,-1,-1,-1,-45,-25],[20,-1,8,2,2,8,-1,20],[5,-1,2,1,1,2,-1,5],[5,-1,2,1,1,2,-1,5],[20,-1,8,2,2,8,-1,20],[-25,-45,-1,-1,-1,-1,-45,-25],[120,-25,20,5,5,20,-25,120]];
  function copy(board) { return board.map(function (row) { return row.slice(); }); }
  function free(board) { return board.reduce(function (n, row) { return n + row.filter(function (x) { return !x; }).length; }, 0); }
  function next(state, move) { var board = copy(state.board), token = state.turn; boardRules.apply(board, move.row, move.column, token); return { board: board, turn: boardRules.other(token) }; }
  function terminal(state) { return !boardRules.moves(state.board, 1).length && !boardRules.moves(state.board, 2).length; }
  function stable(board, token) { var result = 0; [[0,0],[0,7],[7,0],[7,7]].forEach(function (corner) { if (board[corner[0]][corner[1]] === token) { result += 1; } }); return result; }
  function evaluate(state, token) { var score = 0, opponent = boardRules.other(token), mobility = boardRules.moves(state.board, token).length - boardRules.moves(state.board, opponent).length; state.board.forEach(function (line, row) { line.forEach(function (value, column) { if (value === token) { score += WEIGHTS[row][column]; } else if (value === opponent) { score -= WEIGHTS[row][column]; } }); }); return score + mobility * 9 + (stable(state.board, token) - stable(state.board, opponent)) * 45 + (boardRules.score(state.board, token) - boardRules.score(state.board, opponent)); }
  function order(state, moves) { return moves.slice().sort(function (a, b) { return WEIGHTS[b.row][b.column] + b.flips * 2 - WEIGHTS[a.row][a.column] - a.flips * 2; }); }
  return { choose: function (board, token, level) {
    var state = { board: copy(board), turn: token }, choices = order(state, boardRules.moves(board, token)), normalized = HOG.core.aiLevels.normalize(level), profile = HOG.core.aiLevels.profile(level), result, depth;
    if (!choices.length) { return null; }
    if (normalized === 'easy') { return choices[Math.floor((((HOG.core && HOG.core.random && HOG.core.random.next) || function () { return 0.5; }))() * choices.length)]; }
    depth = normalized === 'hard' ? (free(board) <= 10 ? free(board) : 6) : 3;
    result = HOG.core.searchBoard({ state: state, moves: function (position) { return boardRules.moves(position.board, position.turn); }, apply: next, evaluate: evaluate, isTerminal: terminal, order: order, depth: depth, timeBudgetMs: normalized === 'hard' ? 400 : profile.timeBudgetMs, memory: profile.memory, player: token, key: function (position, player, remaining) { return position.board.map(function (row) { return row.join(''); }).join('') + ':' + position.turn + ':' + player + ':' + remaining; } });
    return result.move || choices[0];
  } };
};
