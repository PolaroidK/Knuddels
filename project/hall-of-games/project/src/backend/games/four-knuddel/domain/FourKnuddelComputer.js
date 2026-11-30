// Wählt einen regelkonformen Zug für den Computergegner von 4-Knuddel-Gewinnt.
HOG.game.createFourKnuddelComputer = function () {
  var ORDER = [3, 2, 4, 1, 5, 0, 6];
  var PROFILES = {
    easy: { depth: 4, timeBudgetMs: 260, memory: 512 },
    medium: { depth: 6, timeBudgetMs: 700, memory: 4096 },
    hard: { depth: 10, timeBudgetMs: 1600, memory: 32768 }
  };
  function copy(board) { return board.map(function (row) { return row.slice(); }); }
  function drop(board, column, token) {
    var row;
    for (row = board.length - 1; row >= 0; row -= 1) { if (!board[row][column]) { board[row][column] = token; return row; } }
    return -1;
  }
  function connected(board, row, column, token, dy, dx) {
    var total = 1, y = row + dy, x = column + dx;
    while (y >= 0 && y < board.length && x >= 0 && x < board[0].length && board[y][x] === token) { total += 1; y += dy; x += dx; }
    y = row - dy; x = column - dx;
    while (y >= 0 && y < board.length && x >= 0 && x < board[0].length && board[y][x] === token) { total += 1; y -= dy; x -= dx; }
    return total >= 4;
  }
  function wins(board, column, token) {
    var next = copy(board), row = drop(next, column, token);
    return row >= 0 && [[0, 1], [1, 0], [1, 1], [1, -1]].some(function (direction) { return connected(next, row, column, token, direction[0], direction[1]); });
  }
  function available(board) { return ORDER.filter(function (column) { return !board[0][column]; }); }
  function isUnsafe(board, column, mine, opponent) {
    var next = copy(board), row = drop(next, column, mine);
    return row > 0 && wins(next, column, opponent);
  }
  function safer(board, columns, mine, opponent) {
    var safe = columns.filter(function (column) { return !isUnsafe(board, column, mine, opponent); });
    return safe.length ? safe : columns;
  }
  function scoreWindow(values, mine, theirs) {
    var own = 0, opponent = 0, empty = 0, index;
    for (index = 0; index < values.length; index += 1) {
      if (values[index] === mine) { own += 1; } else if (values[index] === theirs) { opponent += 1; } else { empty += 1; }
    }
    if (own === 3 && empty === 1) { return 120; }
    if (own === 2 && empty === 2) { return 18; }
    if (opponent === 3 && empty === 1) { return -160; }
    if (opponent === 2 && empty === 2) { return -22; }
    return 0;
  }
  function evaluate(board, mine, theirs) {
    var score = 0, row, column, values, index;
    for (row = 0; row < 6; row += 1) { score += board[row][3] === mine ? 9 : board[row][3] === theirs ? -9 : 0; }
    for (row = 0; row < 6; row += 1) { for (column = 0; column < 4; column += 1) { score += scoreWindow([board[row][column], board[row][column + 1], board[row][column + 2], board[row][column + 3]], mine, theirs); } }
    for (column = 0; column < 7; column += 1) { for (row = 0; row < 3; row += 1) { score += scoreWindow([board[row][column], board[row + 1][column], board[row + 2][column], board[row + 3][column]], mine, theirs); } }
    for (row = 0; row < 3; row += 1) { for (column = 0; column < 4; column += 1) { values = []; for (index = 0; index < 4; index += 1) { values.push(board[row + index][column + index]); } score += scoreWindow(values, mine, theirs); } }
    for (row = 0; row < 3; row += 1) { for (column = 3; column < 7; column += 1) { values = []; for (index = 0; index < 4; index += 1) { values.push(board[row + index][column - index]); } score += scoreWindow(values, mine, theirs); } }
    return score;
  }
  function stateAfter(state, column, mine, theirs) {
    var board = copy(state.board), row = drop(board, column, state.turn), won = row >= 0 && [[0, 1], [1, 0], [1, 1], [1, -1]].some(function (direction) { return connected(board, row, column, state.turn, direction[0], direction[1]); });
    return { board: board, turn: state.turn === mine ? theirs : mine, winner: won ? state.turn : null, full: !available(board).length };
  }
  function rival(game, player) { return game.players.filter(function (entry) { return entry.id !== player.id; })[0]; }
  function profileFor(level) {
    var profile = PROFILES[level] || PROFILES.medium;
    return { depth: profile.depth, timeBudgetMs: profile.timeBudgetMs, memory: profile.memory };
  }
  function plannedMove(board, mine, theirs, profile, rootMoves) {
    var root = { board: copy(board), turn: mine, winner: null, full: false }, result = HOG.core.searchBoard({
      state: root, moves: function (state) { return state === root ? rootMoves : available(state.board); },
      apply: function (state, column) { return stateAfter(state, column, mine, theirs); },
      evaluate: function (state, player) { return evaluate(state.board, player, player === mine ? theirs : mine); },
      isTerminal: function (state) { return state.winner ? { winner: state.winner } : state.full; },
      order: function (state, moves) { return ORDER.filter(function (column) { return moves.indexOf(column) !== -1; }); },
      depth: profile.depth, timeBudgetMs: profile.timeBudgetMs, memory: profile.memory, player: mine,
      key: function (state, player, depth) { return state.board.map(function (row) { return row.join(''); }).join('') + ':' + player + ':' + depth; }
    });
    return result.move;
  }
  function levelOf(value) { return HOG.core.aiLevels.normalize(value); }
  function chooseColumn(game, level, selectedComputer) {
      var computer = selectedComputer || game.players.filter(function (player) { return player.computer; })[0], human, columns, winning, blocking, choices, selected;
      if (!computer) { return null; }
      human = rival(game, computer);
      columns = available(game.board);
      if (!human || !columns.length) { return null; }
      level = levelOf(level || computer.level || game.computerLevel);
      winning = columns.filter(function (column) { return wins(game.board, column, computer.token); })[0];
      if (winning !== undefined) { return winning; }
      blocking = columns.filter(function (column) { return wins(game.board, column, human.token); })[0];
      if (blocking !== undefined) { return blocking; }
      choices = safer(game.board, columns, computer.token, human.token);
      selected = plannedMove(game.board, computer.token, human.token, profileFor(level), choices);
      return selected === undefined || selected === null ? choices[0] : selected;
  }
  return {
    // chooseColumn bleibt für bestehende Aufrufer erhalten.
    chooseColumn: chooseColumn,
    profile: profileFor,
    chooseMove: function (view, context) {
      var selected = context && context.seat && view.players.filter(function (player) { return player.id === context.seat; })[0];
      return chooseColumn(view, context && context.level, selected);
    }
  };
};
