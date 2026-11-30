// Domain-Adapter für 4-Knuddel-Gewinnt; lädt keine UI- oder Timer-Module.
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BACKEND = path.resolve(__dirname, '..', '..', '..', 'src', 'backend');

function load(file, context) {
  vm.runInNewContext(fs.readFileSync(path.join(BACKEND, file), 'utf8'), context, { filename: file });
}

function create(random, timeScale) {
  const math = Object.create(Math), context = { HOG: { core: {}, game: {} }, Date, Math: math };
  math.random = random;
  ['core/HogAiLevels.js', 'core/HogBoardSearch.js', 'games/four-knuddel/domain/FourKnuddelComputer.js', 'games/four-knuddel/domain/FourKnuddelMatch.js'].forEach((file) => load(file, context));
  const profile = context.HOG.core.aiLevels.profile;
  context.HOG.core.aiLevels.profile = function (level) { const result = profile(level); result.timeBudgetMs = Math.max(1, result.timeBudgetMs * timeScale); return result; };
  return { match: context.HOG.game.createFourKnuddelMatch(), computer: context.HOG.game.createFourKnuddelComputer() };
}

module.exports = {
  id: 'four-knuddel',
  title: '4-Knuddel-Gewinnt',
  play: function (options) {
    const gameApi = create(options.random, options.timeScale), levels = options.firstA ? [options.levelA, options.levelB] : [options.levelB, options.levelA], players = [{ id: 'a', nick: 'KI A', colour: 'red', computer: true, level: levels[0] }, { id: 'b', nick: 'KI B', colour: 'yellow', computer: true, level: levels[1] }], game = gameApi.match.start(players).game;
    let msA = 0, msB = 0;
    while (game.phase === 'active') {
      const player = game.players.find((entry) => entry.id === game.turn), started = options.now(), move = gameApi.computer.chooseMove(game, { level: player.level, seat: player.id }), spent = options.elapsed(started), result = gameApi.match.drop(player.id, move);
      if (result.error) { throw new Error(result.error); }
      if (player.id === 'a') { msA += spent; } else { msB += spent; }
    }
    const scoreA = !game.winner ? 0.5 : game.winner === 'a' ? 1 : 0;
    gameApi.match.remove(game);
    return { scoreA: options.firstA ? scoreA : 1 - scoreA, msA: options.firstA ? msA : msB, msB: options.firstA ? msB : msA };
  }
};
