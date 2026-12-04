// Fixture Knuddelkästchen: Match mit Computer sowie der Grundtest-Adapter.
const { loadGame } = require('../backend');

function setup(options) {
  const { HOG } = loadGame('knuddelkaestchen', options);
  const match = HOG.game.createKnuddelkaestchenMatch();
  return { HOG, match, computer: HOG.game.createKnuddelkaestchenComputer(match.edgeKeys) };
}

function start(options) {
  const fixture = setup(options);
  const { game } = fixture.match.start([{ id: 'a', nick: 'Alex', colour: 'red' }, { id: 'b', nick: 'Bea', colour: 'blue' }]);
  return { ...fixture, game, players: ['a', 'b'] };
}

const grundtest = {
  start: random => start({ random }),
  view: (state, player) => state.match.snapshot(state.game, player),
  invalid: state => state.match.move(state.players.find(player => player !== state.game.turn), 'h-0-0'),
  step: state => state.match.move(state.game.turn, state.computer.choose(state.game, 'Leicht')),
  finished: state => state.game.phase === 'finished',
  finish: state => state.match.resign(state.players[0]),
  resume: (state, player) => state.match.getGame(player),
  maxSteps: 30,
};

module.exports = { setup, start, grundtest };
