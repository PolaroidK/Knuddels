// Fixture Knuddelcode: Match mit Regeln und Computer sowie der Grundtest-Adapter.
const { loadGame } = require('../backend');

const alexCode = ['red', 'orange', 'yellow', 'green'];
const beaCode = ['blue', 'purple', 'green', 'yellow'];

function setup(options) {
  const { HOG } = loadGame('knuddelcode', options);
  return { HOG, match: HOG.game.createKnuddelcodeMatch() };
}

function duel(options) {
  const { match } = setup(options);
  return { match, game: match.start([{ id: 1, nick: 'Alex' }, { id: 2, nick: 'Bea' }]).game };
}

function activeDuel(options) {
  const result = duel(options);
  result.match.setSecret(1, alexCode); result.match.setSecret(2, beaCode);
  return result;
}

// Grundtest: Die KI rät den Code der Person; das Duell endet regulär nach höchstens zehn Versuchen.
const grundtest = {
  start(random) {
    const { match } = setup({ random });
    const game = match.startComputer({ id: 1, nick: 'Alex' }, { mode: 'KI rät meinen Code', level: 'Leicht' }).game;
    return { match, game, players: ['1'] };
  },
  view: (state, player) => state.match.snapshot(state.game, player),
  invalid: state => state.match.guess(1, alexCode),
  step: state => state.game.phase === 'setup' ? state.match.setSecret(1, alexCode) : state.match.computerGuess(state.game),
  finished: state => state.game.phase === 'finished',
  finish: state => state.match.resign(1),
  resume: (state, player) => state.match.getGame(player),
  maxSteps: 12,
};

module.exports = { alexCode, beaCode, setup, duel, activeDuel, grundtest };
