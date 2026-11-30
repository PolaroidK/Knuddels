// Trifft nachvollziehbare, ausschließlich aus der eigenen Hand abgeleitete Computerzüge.
HOG.game.createMauMauComputer = function (random) {
  var roll = random && random.next || ((HOG.core && HOG.core.random && HOG.core.random.next) || function () { return 0.5; });
  function level(value) { return HOG.core && HOG.core.aiLevels ? HOG.core.aiLevels.normalize(value) : 'medium'; }
  function mistakes(value) { return HOG.core && HOG.core.aiLevels ? HOG.core.aiLevels.profile(value).mistakeRate : .1; }
  function preferredSuit(hand) { var count = { H: 0, D: 0, S: 0, C: 0 }, order = ['H', 'D', 'S', 'C']; hand.forEach(function (card) { count[card.suit] += 1; }); return order.sort(function (left, right) { return count[right] - count[left]; })[0]; }
  function plan(game, match, selectedLevel) { var entry = game && game.players.filter(function (player) { return player.id === game.turn; })[0], legal, card, normalized = level(selectedLevel || entry && entry.level); if (!entry || !entry.computer || game.phase !== 'active') { return null; }
    legal = match.rules.legalCards(game, entry); if (normalized === 'easy' && legal.length && roll() < mistakes(selectedLevel || entry.level)) { card = legal[Math.floor(roll() * legal.length)]; return { type: 'play', cardId: card.id, suit: card.rank === 'J' ? preferredSuit(entry.hand) : null }; } card = legal.sort(function (left, right) { return (normalized === 'hard' ? (left.rank === 'J') - (right.rank === 'J') : 0) || (right.rank === '7') - (left.rank === '7') || (right.rank === 'J') - (left.rank === 'J'); })[0];
    if (!card) { return { type: 'draw' }; } return { type: 'play', cardId: card.id, suit: card.rank === 'J' ? preferredSuit(entry.hand) : null };
  }
  return { plan: plan };
};
