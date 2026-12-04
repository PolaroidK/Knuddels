// Fixture Knuddel ärgere dich nicht: Match und Computer sowie der Grundtest-Adapter.
const { loadGame } = require('../backend');

function setup(options) {
  const { HOG } = loadGame('knuddel-aergere-dich-nicht', options);
  return { HOG, match: HOG.game.createKnuddelAergereDichNichtMatch(HOG.core.random.next), computer: HOG.game.createKnuddelAergereDichNichtComputer() };
}

const people = count => Array.from({ length: count }, (_, index) => ({ id: index + 1, nick: 'P' + (index + 1), colour: ['red', 'yellow', 'blue', 'green'][index] }));

function start(options = {}) {
  const fixture = setup(options), { game } = fixture.match.start(people(options.count ?? 2), options.settings);
  return { ...fixture, game, first: game.players[0], second: game.players[1], players: game.players.map(player => player.id) };
}

const grundtest = {
  start: random => start({ random }),
  view: (state, player) => state.match.snapshot(state.game, player),
  invalid: state => state.match.roll(state.players.find(player => player !== state.game.players[state.game.turnIndex].id)),
  step(state) {
    const active = state.game.players[state.game.turnIndex];
    if (state.game.phase === 'roll') return state.match.roll(active.id);
    return state.match.move(active.id, state.computer.choose(state.game, state.match).id);
  },
  finished: state => state.game.phase === 'finished',
  finish: state => state.match.resign(state.players[0]),
  resume: (state, player) => state.match.getGame(player),
  maxSteps: 60,
};

module.exports = { setup, start, grundtest };
