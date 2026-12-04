// Enthält die unveränderlichen Mau-Mau-Ablege- und Aktionsregeln.
HOG.game.createMauMauRules = function () {
  function matches(card, top, suit) { return card.rank === 'J' || card.suit === suit || card.rank === top.rank; }
  function isCounter(card, game) { return game.pendingDraw > 0 && game.stacking && card.rank === '7'; }
  function legalCards(game, player) {
    if (!game || !player || game.phase !== 'active') { return []; }
    return player.hand.filter(function (card) {
      if (game.drawnCardId && card.id !== game.drawnCardId) { return false; }
      return game.pendingDraw > 0 ? isCounter(card, game) : matches(card, game.top, game.currentSuit);
    });
  }
  function effect(card) {
    if (card.rank === '7') { return { draw: 2 }; }
    if (card.rank === '8') { return { skip: true }; }
    if (card.rank === 'A') { return { reverse: true }; }
    if (card.rank === 'J') { return { chooseSuit: true }; }
    return {};
  }
  return { legalCards: legalCards, matches: matches, effect: effect };
};
