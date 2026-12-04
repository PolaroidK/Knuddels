// Fixture Knuno: Kartenmatch für zwei Personen sowie der Grundtest-Adapter.
const { loadGame } = require('../backend');

function setup(options = {}) {
  const { HOG } = loadGame('knuno', options);
  return { HOG, match: HOG.game.createKnunoMatch(options.random) };
}

function start(options, stacking = false) {
  const fixture = setup(options), { game } = fixture.match.start([{ id: 'a', nick: 'Anna' }, { id: 'b', nick: 'Ben' }], { stacking });
  return { ...fixture, game, players: ['a', 'b'] };
}

const grundtest = {
  start: random => start({ random }, true),
  view: (state, player) => state.match.snapshot(state.game, player),
  invalid: state => state.match.draw(state.game.players[1 - state.game.turn].id),
  step(state) {
    const current = state.game.players[state.game.turn], { legal } = state.match.snapshot(state.game, current.id);
    const result = legal.cards.length ? state.match.play(current.id, legal.cards[0], 'red') : state.match.draw(current.id);
    if (state.game.phase === 'active' && current.hand.length === 1) state.match.call(current.id);
    return result;
  },
  finished: state => state.game.phase === 'finished',
  finish: state => state.match.resign('a'),
  resume: (state, player) => state.match.getGame(player),
  maxSteps: 300,
};

module.exports = { setup, start, grundtest };
