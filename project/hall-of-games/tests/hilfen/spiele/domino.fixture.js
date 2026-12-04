// Fixture Domino: Steine, Regeln, Match und Computer sowie der Grundtest-Adapter.
const { loadGame, seeded } = require('../backend');


function setup({ random = seeded(42), count = 2 } = {}) {
  const { HOG } = loadGame('domino', { random });
  const tiles = HOG.game.DominoTiles, rules = HOG.game.createDominoRules(tiles), snapshot = HOG.game.createDominoSnapshot(rules);
  const match = HOG.game.createDominoMatch(tiles, rules, HOG.core.random, snapshot);
  const players = Array.from({ length: count }, (_, seat) => ({ id: seat ? 'cpu-' + seat : 'human', nick: seat ? 'Computer ' + seat : 'Testgast', computer: !!seat, colour: ['green', 'red', 'blue', 'yellow'][seat] }));
  const game = match.start(players, 'medium').game;
  return { HOG, tiles, rules, snapshot, match, game, computer: HOG.game.createDominoComputer(tiles, rules, HOG.core.aiLevels, HOG.core.random), // Wiederaufnehmen und Ansichten öffnen nur Menschen; Computerplätze haben keine Sitzung.
    players: players.filter(player => !player.computer).map(player => player.id) };
}

const request = (game, extra) => Object.assign({ matchId: game.id, revision: game.turn }, extra);
const find = (f, a, b) => f.tiles.list().find(tile => tile.a === a && tile.b === b).id;

// Setzt eine übersichtliche Spielsituation mit einem Startstein und festen Händen.
function situation(f, { hands, stock = [], left = 6, right = 6, current = 0 }) {
  const game = f.game;
  game.chain = [{ id: 1, tile: find(f, Math.min(left, right), Math.max(left, right)), left, right, seat: 1 }];
  Object.assign(game, { current, drawn: false, stock, passes: 0 });
  hands.forEach((hand, index) => { game.players[index].hand = hand; });
  return game;
}

const grundtest = {
  start: random => setup({ random }),
  view: (state, player) => state.snapshot(state.game, player),
  invalid: state => state.match.act(state.game, (state.game.current + 1) % state.game.players.length, request(state.game, { type: 'pass' })),
  step(state) {
    const choice = state.computer.choose(state.computer.view(state.game), 'easy');
    return state.match.act(state.game, state.game.current, request(state.game, choice));
  },
  finished: state => state.game.phase === 'finished',
  finish: state => state.match.resign('human', request(state.game)),
  resume: (state, player) => state.match.getGame(player),
  maxSteps: 120,
};

module.exports = { setup, request, find, situation, grundtest };
