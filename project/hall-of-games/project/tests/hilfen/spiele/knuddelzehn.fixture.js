// Fixture Knuddelzehn: Match mit vorgegebener Würfelfolge und Computer sowie der Grundtest-Adapter.
const { loadGame } = require('../backend');

// values: Zufallswerte 0–1 im Kreis; ohne Angabe gesteuerter Zufall.
function setup({ values, random } = {}) {
  let index = 0;
  const source = values ? () => values[index++ % values.length] : random;
  const { HOG, context } = loadGame('knuddelzehn', { random: source });
  return { HOG, match: HOG.game.createKnuddelzehnMatch(context.Math.random), computer: HOG.game.createKnuddelzehnComputer() };
}

function start(count = 2, options) {
  const fixture = setup(options), { game } = fixture.match.start(Array.from({ length: count }, (_, index) => ({ id: index + 1, nick: 'P' + (index + 1) })));
  return { ...fixture, game, players: game.players.map(entry => entry.id) };
}

function step(state) {
  const { game, match, computer } = state, entry = game.players.find(item => item.id === game.turn);
  if (!entry.dice.length) return match.beginRoll(entry.id);
  const plan = computer.plan(entry, match.rules, 'medium');
  return plan.bank ? match.bank(entry.id, plan.indexes) : match.continueRisk(entry.id, plan.indexes);
}

const grundtest = {
  start: random => start(2, { random }),
  view: (state, player) => state.match.snapshot(state.game, player),
  invalid: state => state.match.beginRoll(state.players.find(player => player !== state.game.turn)),
  step,
  finished: state => state.game.phase === 'finished',
  finish: state => state.match.resign(state.players[0]),
  resume: (state, player) => state.match.getGame(player),
  maxSteps: 160,
};

module.exports = { setup, start, grundtest };
