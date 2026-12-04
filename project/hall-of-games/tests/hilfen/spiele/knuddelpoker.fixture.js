// Fixture Knuddelpoker: Match mit vorgegebener Würfelfolge und Computer sowie der Grundtest-Adapter.
const { loadGame } = require('../backend');

// values: Zufallswerte 0–1 im Kreis; ohne Angabe gesteuerter Zufall.
function setup({ values, random } = {}) {
  let index = 0;
  const source = values ? () => values[index++ % values.length] : random;
  const { HOG, context } = loadGame('knuddelpoker', { random: source });
  return { HOG, match: HOG.game.createKnuddelpokerMatch(context.Math.random), computer: HOG.game.createKnuddelpokerComputer() };
}

function start(count = 2, options) {
  const fixture = setup(options), { game } = fixture.match.start(Array.from({ length: count }, (_, index) => ({ id: index + 1, nick: 'P' + (index + 1) })));
  return { ...fixture, game, players: game.players.map(entry => entry.id) };
}

function step(state) {
  const { game, match, computer } = state;
  if (game.phase === 'round-result') return match.nextRound(game.turn);
  const entry = game.players.find(item => item.id === game.turn), plan = computer.plan(entry, match.rules, 'medium');
  return plan.type === 'bank' ? match.bank(entry.id) : match.roll(entry.id, plan.held);
}

const grundtest = {
  start: random => start(2, { random }),
  view: (state, player) => state.match.snapshot(state.game, player),
  invalid: state => state.match.roll(state.players.find(player => player !== state.game.turn), []),
  step,
  finished: state => state.game.phase === 'finished',
  finish: state => state.match.resign(state.players[0]),
  resume: (state, player) => state.match.getGame(player),
  maxSteps: 150,
};

module.exports = { setup, start, grundtest };
