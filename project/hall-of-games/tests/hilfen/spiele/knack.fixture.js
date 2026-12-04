// Fixture Knack: Match mit Wertung und Computerplan sowie der Grundtest-Adapter.
const { loadGame } = require('../backend');

function setup(options) {
  const { HOG } = loadGame('knack', options);
  return { HOG, match: HOG.game.createKnackMatch(HOG.core.random.next), computer: HOG.game.createKnackComputer(HOG.core.random.next) };
}

const people = count => Array.from({ length: count }, (_, index) => ({ id: index + 1, nick: 'P' + (index + 1), colour: ['red', 'blue', 'green', 'yellow'][index] }));
const hand = (suit, ranks) => ranks.map(rank => ({ id: suit + '-' + rank, suit, rank }));

function start(options = {}) {
  const fixture = setup(options), { game } = fixture.match.start(people(options.count ?? 2));
  return { ...fixture, game, players: game.players.map(player => player.id) };
}

// Führt den Computerplan für die Person am Zug aus, wie es HogKnackEvents tut.
function play(state, entry) {
  const plan = state.computer.plan(state.game, 'easy'), { match } = state;
  if (plan?.type === 'swap') return match.swap(entry.id, plan.handId, plan.tableId);
  if (plan?.type === 'all') return match.swapAll(entry.id);
  if (plan?.type === 'knock') return match.knock(entry.id);
  return match.push(entry.id);
}

const grundtest = {
  start: random => start({ random }),
  view: (state, player) => state.match.snapshot(state.game, player),
  invalid: state => state.match.push(state.players.find(player => player !== state.game.turn)),
  step(state) {
    if (state.game.phase === 'round-end') return state.match.nextRound(state.players[0]);
    return play(state, state.game.players.find(player => player.id === state.game.turn));
  },
  finished: state => state.game.phase === 'finished',
  finish: state => state.match.resign(state.players[0]),
  resume: (state, player) => state.match.getGame(player),
  maxSteps: 200,
};

module.exports = { setup, start, people, hand, grundtest };
