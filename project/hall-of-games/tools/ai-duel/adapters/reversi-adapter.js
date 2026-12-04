// Simuliert zwei Knuddelversi-Computer direkt über Brettregeln und Computerlogik.
'use strict';

const loader = require('../domain-loader');

module.exports = {
  id: 'reversi', title: 'Knuddelversi',
  play: function (options) {
    const context = loader.create(options.random, ['core/HogAiLevels.js', 'core/HogBoardSearch.js', 'games/reversi/domain/ReversiBoard.js', 'games/reversi/domain/ReversiComputer.js'], options.timeScale), board = context.HOG.game.createReversiBoard(), computer = context.HOG.game.createReversiComputer(board), levels = options.firstA ? [options.levelA, options.levelB] : [options.levelB, options.levelA], state = { board: board.create(), token: 1 };
    let passed = 0, msA = 0, msB = 0;
    while (passed < 2) {
      const moves = board.moves(state.board, state.token);
      if (!moves.length) { state.token = board.other(state.token); passed += 1; continue; }
      const started = options.now(), move = computer.choose(state.board, state.token, state.token === 1 ? levels[0] : levels[1]), spent = options.elapsed(started);
      board.apply(state.board, move.row, move.column, state.token);
      if (state.token === 1) { msA += spent; } else { msB += spent; }
      state.token = board.other(state.token); passed = 0;
    }
    const a = board.score(state.board, 1), b = board.score(state.board, 2), scoreA = a === b ? 0.5 : a > b ? 1 : 0;
    return { scoreA: options.firstA ? scoreA : 1 - scoreA, msA: options.firstA ? msA : msB, msB: options.firstA ? msB : msA };
  }
};
