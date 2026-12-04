// Fixture Knuddelminen: Brett und Match mit steuerbarem Zufall und steuerbarer Uhr sowie der Grundtest-Adapter.
const { loadGame } = require('../backend');

function setup({ random = () => 0, clock = () => 1000 } = {}) {
  const { HOG } = loadGame('knuddelminen', { random });
  return { HOG, board: HOG.game.createKnuddelminenBoard(random), match: HOG.game.createKnuddelminenMatch(HOG.game.createKnuddelminenBoard(random), clock) };
}

function start(options, players = [{ id: 'a', nick: 'Alex' }, { id: 'b', nick: 'Bea' }], difficulty = 'easy') {
  const fixture = setup(options);
  return { ...fixture, game: fixture.match.start(players, difficulty).game, players: players.map(entry => entry.id) };
}

// Deckt das Feld index der Person auf (Zeile und Spalte aus der Brettbreite).
const reveal = (state, playerId, index) => state.match.reveal(playerId, Math.floor(index / state.game.difficulty.width), index % state.game.difficulty.width);

const grundtest = {
  // Alleinpartie; Knuddelminen hat keinen Computer. Die Strategie deckt jeweils das nächste sichere Feld auf.
  start: random => start({ random }, [{ id: 'a', nick: 'Alex' }]),
  view: (state, player) => state.match.snapshot(state.game, player),
  invalid: state => state.match.flag('a', 0, 0),
  step(state) {
    const board = state.game.players[0].board;
    return board ? reveal(state, 'a', board.cells.findIndex(cell => !cell.mine && !cell.revealed)) : state.match.reveal('a', 0, 0);
  },
  finished: state => state.game.phase === 'finished',
  finish: state => state.match.resign('a'),
  resume: (state, player) => state.match.getGame(player),
  maxSteps: 60,
};

module.exports = { setup, start, reveal, grundtest };
