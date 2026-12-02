// Fixture Mau-Mau: Match mit französischem Blatt und Computer sowie der Grundtest-Adapter.
const { loadGame } = require('../backend');

function setup(options = {}) {
  const { HOG, context } = loadGame('mau-mau', options);
  const match = HOG.game.createMauMauMatch(context.Math.random);
  return { HOG, match, computer: HOG.game.createMauMauComputer() };
}

const people = count => Array.from({ length: count }, (_, index) => ({ id: index + 1, nick: 'P' + (index + 1), colour: ['red', 'blue', 'green', 'yellow'][index] }));
const cards = (suit, ranks) => ranks.map(rank => ({ id: suit + '-' + rank, suit, rank }));

function start(options, entries = people(2)) {
  const fixture = setup(options), { game } = fixture.match.start(entries, { stacking: true });
  return { ...fixture, game, players: entries.map(entry => String(entry.id)) };
}

const grundtest = {
  start: random => start({ random }),
  view: (state, player) => state.match.snapshot(state.game, player),
  invalid: state => state.match.draw(state.players.find(player => player !== state.game.turn)),
  step(state) {
    const id = state.game.turn, { legal } = state.match.snapshot(state.game, id);
    const result = legal.cards.length ? state.match.play(id, legal.cards[0], 'H') : state.match.draw(id);
    const entry = state.game.players.find(player => player.id === id);
    if (state.game.phase === 'active' && entry.hand.length === 1) state.match.callMau(id);
    return result;
  },
  finished: state => state.game.phase === 'finished',
  finish: state => state.match.resign(state.players[0]),
  resume: (state, player) => state.match.getGame(player),
  maxSteps: 300,
};

module.exports = { setup, start, people, cards, grundtest };
