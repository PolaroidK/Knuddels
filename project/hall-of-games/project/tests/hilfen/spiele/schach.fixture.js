// Fixture Schach: gemeinsame Schachregeln, Uhr, Match und Computer sowie der Grundtest-Adapter.
const { loadGame } = require('../backend');

function setup(options) {
  const { HOG, context } = loadGame('schach', options);
  const clock = HOG.game.createChessClock();
  return { HOG, chess: context.HogChessRules, clock, match: HOG.game.createChessMatch(clock), computer: HOG.game.createChessComputer() };
}

function start(options, startOptions) {
  const fixture = setup(options), { game } = fixture.match.start([{ id: 'w', nick: 'Weiß' }, { id: 'b', nick: 'Schwarz' }], startOptions);
  return { ...fixture, game, players: ['w', 'b'] };
}

// Zieht eine Folge in algebraischen Feldnamen, etwa ['f2', 'f3'].
function play(state, moves) {
  return moves.map(([from, to], index) => state.match.move(index % 2 ? 'b' : 'w', { from: state.chess.index(from), to: state.chess.index(to) }));
}

const grundtest = {
  start: random => start({ random }),
  view: (state, player) => state.match.snapshot(state.game, player),
  invalid: state => state.match.move('b', { from: state.chess.index('e7'), to: state.chess.index('e5') }),
  step(state) {
    const side = state.game.state.turn, move = state.computer.choose(state.game.state, 'Anfänger');
    return state.match.move(side, move);
  },
  finished: state => state.game.phase === 'finished',
  // Schachpartien enden innerhalb der kleinen Zugobergrenze in der Regel nicht; dann endet die Partie per Aufgabe.
  finish: state => state.match.resign('w'),
  resume: (state, player) => state.match.getGame(player),
  maxSteps: 6,
};

module.exports = { setup, start, play, grundtest };
