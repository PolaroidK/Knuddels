// Bewertet ausschließlich vom Brettmodul erlaubte Dame-Züge inklusive Schlagketten.
HOG.game.createDameComputer = function (boardRules) {
  function row(square) { return Math.floor(square / 8); }
  function clone(state) { return { board: state.board.slice(), turn: state.turn, forcedFrom: state.forcedFrom, winner: state.winner }; }
  function other(side) { return side === 1 ? -1 : 1; }
  function moves(state) { return boardRules.legal(state.board, state.turn, state.forcedFrom); }
  function apply(state, move) {
    var next = clone(state), piece = next.board[move.from], crowned, jumps;
    next.board[move.from] = 0; next.board[move.to] = piece;
    if (move.capture !== null) { next.board[move.capture] = 0; }
    crowned = boardRules.promote(next.board, move.to);
    if (move.capture !== null && !crowned) { jumps = boardRules.jumps(next.board, move.to); if (jumps.length) { next.forcedFrom = move.to; return next; } }
    next.forcedFrom = null; next.turn = other(state.turn);
    if (!boardRules.count(next.board, next.turn) || !moves(next).length) { next.winner = state.turn; }
    return next;
  }
  function evaluate(state, side) {
    var score = 0, mine = 0, theirs = 0;
    state.board.forEach(function (piece, square) {
      var owner, progress, centre;
      if (!piece) { return; }
      owner = piece > 0 ? 1 : -1; progress = owner === 1 ? 7 - row(square) : row(square); centre = 3.5 - Math.abs(3.5 - square % 8);
      score += (owner === side ? 1 : -1) * (Math.abs(piece) === 2 ? 300 : 100 + progress * 9 + centre * 5 + (row(square) === (owner === 1 ? 7 : 0) ? 18 : 0));
      if (owner === side) { mine += 1; } else { theirs += 1; }
    });
    return score + (moves(state).length * (state.turn === side ? 5 : -5)) + (mine - theirs) * 4;
  }
  function ordered(state, choices) { return choices.slice().sort(function (a, b) { return (b.capture !== null) - (a.capture !== null) || (Math.abs(state.board[b.from]) === 2) - (Math.abs(state.board[a.from]) === 2); }); }
  function level(value) { return HOG.core.aiLevels.normalize(value); }
  return { choose: function (game, entry, strength) {
    var current = { board: game.board.slice(), turn: entry.side, forcedFrom: game.forcedFrom, winner: null }, choices = ordered(current, moves(current)), selected, setup;
    if (!choices.length) { return null; }
    setup = HOG.core.aiLevels.profile(strength);
    if (level(strength) === 'easy') { return choices[Math.floor((((HOG.core && HOG.core.random && HOG.core.random.next) || function () { return 0.5; }))() * choices.length)]; }
    selected = HOG.core.searchBoard({ state: current, moves: moves, apply: apply, evaluate: evaluate, isTerminal: function (state) { return state.winner ? { winner: state.winner } : false; }, order: ordered, depth: level(strength) === 'hard' ? 8 : 3, timeBudgetMs: level(strength) === 'hard' ? 400 : setup.timeBudgetMs, memory: setup.memory, player: entry.side, key: function (state, player, depth) { return state.board.join('') + ':' + state.turn + ':' + state.forcedFrom + ':' + player + ':' + depth; } });
    return selected.move || choices[0];
  } };
};
