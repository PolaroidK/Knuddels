// Fixture 4 Knuddel: Match und Computer sowie der Grundtest-Adapter.
const { loadGame } = require('../backend');

function setup(options) {
  const { HOG } = loadGame('four-knuddel', options);
  return { HOG, match: HOG.game.createFourKnuddelMatch(HOG.core.random.next), computer: HOG.game.createFourKnuddelComputer() };
}

function start(options) {
  const fixture = setup(options);
  const { game } = fixture.match.start([{ id: 1, nick: 'Alex' }, { id: 2, nick: 'Bea' }]);
  return { ...fixture, game, players: ['1', '2'] };
}

const grundtest = {
  start: random => start({ random }),
  view: (state, player) => state.match.snapshot(state.game, player),
  invalid: state => state.match.drop(state.game.turn, 7),
  step(state) {
    const entry = state.game.players.find(player => player.id === state.game.turn);
    return state.match.drop(entry.id, state.computer.chooseColumn(state.game, 'easy', entry));
  },
  finished: state => state.game.phase === 'finished',
  finish: state => state.match.resign(state.players[0]),
  resume: (state, player) => state.match.getGame(player),
  maxSteps: 42,
};

module.exports = { setup, start, grundtest };
