// Fixture Knuddelpfade: Wegkacheln, Match und Computer sowie der Grundtest-Adapter.
const { loadGame } = require('../backend');

function setup(options) {
  const { HOG } = loadGame('knuddelpfade', options), random = HOG.core.random;
  const tiles = HOG.game.createKnuddelpfadeTiles();
  return { HOG, tiles, match: HOG.game.createKnuddelpfadeMatch(tiles, random), computer: HOG.game.createKnuddelpfadeComputer(tiles, random) };
}

function start(options, entries = [{ id: 1, nick: 'Alex' }, { id: 2, nick: 'Bea' }]) {
  const fixture = setup(options), { game } = fixture.match.start(entries);
  return { ...fixture, game, players: entries.map(entry => String(entry.id)) };
}

const grundtest = {
  start: random => start({ random }),
  view: (state, player) => state.match.snapshot(state.game, player),
  invalid: state => state.match.place(state.game.players[(state.game.turnIndex + 1) % 2].id, 0, 0),
  step(state) {
    const entry = state.game.players[state.game.turnIndex], choice = state.computer.choose(state.game, entry, 'easy');
    return state.match.place(entry.id, choice.index, choice.rotation);
  },
  finished: state => state.game.phase === 'finished',
  finish: state => state.match.resign(state.players[0]),
  resume: (state, player) => state.match.getGame(player),
  maxSteps: 80,
};

module.exports = { setup, start, grundtest };
