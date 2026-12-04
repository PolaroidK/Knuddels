// Fixture Knuddelversi: Brett, Computer und Match gegen den Computer sowie der Grundtest-Adapter.
const { loadGame } = require('../backend');

function setup(options) {
  const { HOG } = loadGame('reversi', options);
  const board = HOG.game.createReversiBoard(), computer = HOG.game.createReversiComputer(board);
  return { HOG, board, computer, match: HOG.game.createReversiMatch(board, computer, HOG.game.createReversiColours()) };
}

function start(options, player = { id: 1, nick: 'Alex' }) {
  const fixture = setup(options), result = fixture.match.start(player);
  return { ...fixture, game: result.game, notice: result.notice, players: ['1'] };
}

const grundtest = {
  start: random => start({ random }, { id: 1, nick: 'Alex', level: 'Anfänger' }),
  view: state => state.match.snapshot(state.game),
  invalid: state => state.match.move('1', 0, 0),
  step(state) {
    if (state.game.turn === 2) return state.match.computerMove(state.game);
    const [move] = state.board.moves(state.game.board, 1);
    return state.match.move('1', move.row, move.column);
  },
  finished: state => state.game.phase === 'finished',
  finish: state => state.match.resign('1'),
  resume: (state, player) => state.match.getGame(player),
  maxSteps: 80,
};

module.exports = { setup, start, grundtest };
