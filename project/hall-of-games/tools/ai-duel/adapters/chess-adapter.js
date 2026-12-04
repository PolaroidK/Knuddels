// Domain-only Schachduell. Die Partien verwenden dieselben Regeln und dieselbe
// Computerentscheidung wie der Server, aber keine Uhr, Events oder UI.
'use strict';

const loader = require('../domain-loader');

function api(random, scale) {
  const context = loader.create(random, [
    'core/HogAiLevels.js', 'core/HogBoardSearch.js',
    'games/schach/shared/ChessBoard.js', 'games/schach/shared/ChessMoves.js',
    'games/schach/shared/ChessExecution.js', 'games/schach/shared/ChessStatus.js',
    'games/schach/shared/ChessNotation.js', 'games/schach/domain/ChessComputer.js'
  ], scale);
  const profile = context.HOG.core.aiLevels.profile;
  context.HOG.core.aiLevels.profile = (level) => {
    const result = profile(level);
    result.timeBudgetMs = Math.max(1, result.timeBudgetMs * scale);
    return result;
  };
  return { rules: context.HogChessRules, computer: context.HOG.game.createChessComputer() };
}

module.exports = {
  id: 'schach', title: 'Schach',
  play: function (options) {
    const duel = api(options.random, options.timeScale), levels = options.firstA ? [options.levelA, options.levelB] : [options.levelB, options.levelA], state = duel.rules.create();
    let msA = 0, msB = 0, plies = 0, status = duel.rules.status(state);
    while (status.phase === 'active' && plies++ < 320) {
      const isA = state.turn === 'w', level = isA ? levels[0] : levels[1], started = options.now(), move = duel.computer.choose(state, level), spent = options.elapsed(started);
      if (!move || !duel.rules.apply(state, move)) { throw new Error('Schachcomputer lieferte keinen legalen Zug.'); }
      if (isA) { msA += spent; } else { msB += spent; }
      status = duel.rules.status(state);
    }
    const whiteScore = status.phase === 'finished' && status.result === '1-0' ? 1 : status.phase === 'finished' && status.result === '0-1' ? 0 : 0.5;
    return { scoreA: options.firstA ? whiteScore : 1 - whiteScore, msA: options.firstA ? msA : msB, msB: options.firstA ? msB : msA };
  }
};
