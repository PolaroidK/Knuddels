// Fixture Knuffeln: Match mit vorgegebener Würfelfolge und Computer sowie der Grundtest-Adapter.
const { loadGame } = require('../backend');

// values: Zufallswerte 0–1 im Kreis; ohne Angabe gesteuerter Zufall.
function setup({ values, random } = {}) {
  let index = 0;
  const source = values ? () => values[index++ % values.length] : random;
  const { HOG, context } = loadGame('knuffeln', { random: source });
  return { HOG, match: HOG.game.createKnuffelnMatch(context.Math.random), computer: HOG.game.createKnuffelnComputer(HOG.game.createKnuffelnRules()) };
}

function start(count = 2, options) {
  const fixture = setup(options), names = ['Alex', 'Sam', 'Kim', 'Lou'];
  const { game } = fixture.match.start(names.slice(0, count).map((nick, index) => ({ id: index + 1, nick })));
  return { ...fixture, game, players: game.players.map(entry => entry.id) };
}

// Ein Wurf, ein mittlerer Nachwurf, dann die beste Wertung – wie der Computerablauf, ohne Wartezeit.
function step(state) {
  const { game, match, computer } = state, view = match.snapshot(game, game.turn);
  if (game.rolls === 0) return match.roll(game.turn, []);
  if (game.rolls === 1) return match.roll(game.turn, computer.chooseKeep(view, 'medium'));
  return match.score(game.turn, computer.chooseCategory(view, 'medium'));
}

const grundtest = {
  start: random => start(2, { random }),
  view: (state, player) => state.match.snapshot(state.game, player),
  invalid: state => state.match.roll(state.players.find(player => player !== state.game.turn), []),
  step,
  finished: state => state.game.phase === 'finished',
  finish: state => state.match.resign(state.players[0]),
  resume: (state, player) => state.match.getGame(player),
  maxSteps: 90,
};

module.exports = { setup, start, grundtest };
