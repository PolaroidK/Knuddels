// Fixture Knuddelnetz: Kacheln, Geometrie, Wertung, Match und Computer sowie der Grundtest-Adapter.
const { loadGame } = require('../backend');


function setup(options = {}) {
  const { HOG } = loadGame('knuddelnetz', options.random ? { random: options.random } : {});
  const api = HOG.game, tiles = api.NetzTiles, geometry = api.NetzGeometry;
  const placement = api.createNetzPlacement(tiles, geometry), networks = api.createNetzNetworks(tiles, geometry), longest = api.createNetzLongestRoute(tiles, geometry);
  const scoring = api.createNetzScoring(networks, longest), rules = api.createNetzRules(tiles, placement);
  const random = HOG.core.createRandom(options.random || (() => .12));
  const match = api.createNetzMatch(rules, scoring, options.roll || (() => HOG.core.dice.many(4, random.next)), api.createNetzSnapshot(scoring, rules));
  const players = options.solo ? [{ id: 'a', nick: 'Alex' }] : [{ id: 'a', nick: 'Alex' }, { id: 'b', nick: 'Bea' }];
  const game = match.start(players, { timeout: false }).game;
  const computer = api.createNetzComputer(rules, scoring, geometry, HOG.core.aiLevels, random);
  return { HOG, tiles, geometry, placement, networks, longest, scoring, rules, match, game, computer, players: players.map(entry => entry.id) };
}

const request = (game, player, move = {}) => ({ matchId: game.id, round: game.round, revision: player.revision, ...move });

// Setzt alle möglichen Teile der Runde und meldet die Person fertig.
function completeRound(f, player) {
  for (let moves; (moves = f.rules.moves(player, f.game.dice, false)).length;) {
    const result = f.match.place(player.id, request(f.game, player, moves[0]));
    if (result.error) throw Error(result.error);
  }
  return f.match.ready(player.id, request(f.game, player));
}

const grundtest = {
  start: random => setup({ random }),
  view: (state, player) => state.match.snapshot(state.game, player),
  invalid(state) {
    const player = state.game.players[0], move = state.rules.moves(player, state.game.dice, false)[0];
    return state.match.place(player.id, { ...request(state.game, player, move), matchId: 'fremd' });
  },
  // Beide Personen spielen gleichzeitig; der Computer entscheidet für die erste noch nicht fertige Person.
  step(state) {
    const player = state.game.players.find(entry => !entry.ready), move = state.computer.choose(state.game, player, 'easy'), input = request(state.game, player, move);
    return move.ready ? state.match.ready(player.id, input) : state.match.place(player.id, input);
  },
  finished: state => state.game.phase === 'finished',
  finish: state => state.match.resign('a'),
  resume: (state, player) => state.match.getGame(player),
  maxSteps: 150,
};

module.exports = { setup, request, completeRound, grundtest };
