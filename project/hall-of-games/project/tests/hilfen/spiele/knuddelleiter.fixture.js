// Fixture Knuddelleiter: Brett und Match; der Grundtest nutzt den Würfelbrett-Adapter aus der Knuddelgans-Fixture.
const { loadGame } = require('../backend');
const { people, rollGrundtest } = require('./knuddelgans.fixture');

function setup(options) {
  const { HOG } = loadGame('knuddelleiter', options);
  const board = HOG.game.createKnuddelleiterBoard();
  return { HOG, board, match: HOG.game.createKnuddelleiterMatch(board), computer: HOG.game.createKnuddelleiterComputer() };
}

function start(count = 2, options) {
  const fixture = setup(options), { game } = fixture.match.start(people(count, 'l'));
  return { ...fixture, game, players: game.players.map(entry => entry.id) };
}

const grundtest = rollGrundtest(options => start(2, options), 150);

module.exports = { setup, start, grundtest };
