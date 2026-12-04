// Fixture Knuddelmory: Match mit steuerbarem Mischen sowie der Grundtest-Adapter.
const { loadGame } = require('../backend');

function start({ random = () => .37 } = {}, size = 'small') {
  const { HOG } = loadGame('knuddelmory', { random });
  const match = HOG.game.createKnuddelmoryMatch(random);
  return { HOG, match, game: match.start([{ id: 'a', nick: 'Alex' }, { id: 'b', nick: 'Bea' }], size).game, players: ['a', 'b'] };
}

const pair = (game, motif) => game.cards.filter(card => card.motif === motif).map(card => card.index);

const grundtest = {
  start: random => start({ random }),
  view: (state, player) => state.match.snapshot(state.game, player),
  invalid: state => state.match.flip(state.players.find(player => player !== state.game.turn), 0),
  // Gesteuerte Strategie: erste verdeckte Karte, danach ihr Gegenstück; ein Fehlversuch wird aufgelöst.
  step(state) {
    const { game, match } = state;
    if (game.phase === 'resolving') return match.resolve(game);
    if (game.open.length) return match.flip(game.turn, pair(game, game.cards[game.open[0]].motif).find(index => index !== game.open[0]));
    return match.flip(game.turn, game.cards.find(card => card.state === 'back').index);
  },
  finished: state => state.game.phase === 'finished',
  finish: state => state.match.resign(state.players[0]),
  resume: (state, player) => state.match.getGame(player),
  maxSteps: 40,
};

module.exports = { start, pair, grundtest };
