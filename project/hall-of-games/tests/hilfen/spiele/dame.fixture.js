// Fixture Knuddel-Dame: Domäne mit Brett, Match und Computer sowie der Grundtest-Adapter.
const { loadGame } = require('../backend');

function setup(options) {
  const { HOG } = loadGame('dame', options);
  const board = HOG.game.createDameBoard();
  return { HOG, board, match: HOG.game.createDameMatch(board), computer: HOG.game.createDameComputer(board) };
}

function start(options) {
  const fixture = setup(options);
  const { game } = fixture.match.start([{ id: 'a', nick: 'Alex', colour: 'red' }, { id: 'b', nick: 'Bea', colour: 'blue' }]);
  return { ...fixture, game, players: ['a', 'b'] };
}

const grundtest = {
  start: random => start({ random }),
  view: (state, player) => state.match.snapshot(state.game, player),
  invalid: state => state.match.move(state.players.find(player => player !== state.game.turn), 40, 33),
  step(state) {
    const entry = state.game.players.find(player => player.id === state.game.turn), choice = state.computer.choose(state.game, entry, 'Leicht');
    return state.match.move(entry.id, choice.from, choice.to);
  },
  finished: state => state.game.phase === 'finished',
  finish: state => state.match.resign(state.players[0]),
  resume: (state, player) => state.match.getGame(player),
  maxSteps: 60,
};

module.exports = { setup, start, grundtest };
