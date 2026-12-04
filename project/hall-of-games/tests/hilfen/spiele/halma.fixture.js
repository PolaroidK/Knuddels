// Fixture Sternhalma: Geometrie, Zugregeln, Match und Computer sowie der Grundtest-Adapter.
const { loadGame } = require('../backend');

function setup(options) {
  const { HOG } = loadGame('halma', options);
  const geometry = HOG.game.createHalmaGeometry(), moves = HOG.game.createHalmaMoves(geometry), computer = HOG.game.createHalmaComputer(geometry, moves);
  return { HOG, geometry, moves, computer, match: HOG.game.createHalmaMatch(geometry, moves, computer) };
}

function start(options = {}) {
  const fixture = setup(options), total = options.total ?? 2;
  const { game } = fixture.match.start(Array.from({ length: total }, (_, index) => ({ id: 'p' + index, nick: 'Halma ' + index, colour: ['red', 'yellow', 'green', 'blue', 'purple', 'turquoise'][index] })));
  return { ...fixture, game, players: game.players.map(player => player.id) };
}

const grundtest = {
  start: random => start({ random }),
  view: (state, player) => state.match.snapshot(state.game, player),
  invalid: state => state.match.move(state.players[1], state.game.pieces.find(piece => piece.owner === state.players[1]).id, '0:0'),
  step(state) {
    const player = state.game.players[state.game.turnIndex], choice = state.computer.choose(state.game, state.match.available(state.game, player), player);
    return state.match.move(player.id, choice.token, choice.to);
  },
  finished: state => state.game.phase === 'finished',
  finish: state => state.match.resign(state.players[0]),
  resume: (state, player) => state.match.getGame(player),
  // Reguläre Zielabschlüsse dauern Hunderte Züge; der Grundtest begrenzt auf wenige Züge und endet per Aufgabe.
  maxSteps: 12,
};

module.exports = { setup, start, grundtest };
