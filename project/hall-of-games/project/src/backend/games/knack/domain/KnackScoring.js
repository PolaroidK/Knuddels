// Wertet eine Knack-Hand unabhängig vom Spielzustand aus.
HOG.game.createKnackScoring = function () {
  var faces = { A: 11, K: 10, Q: 10, J: 10 };
  function cardValue(card) { return faces[card.rank] || Number(card.rank); }
  function value(hand) {
    var totals = {}, best = 0, same;
    (hand || []).forEach(function (card) { totals[card.suit] = (totals[card.suit] || 0) + cardValue(card); });
    Object.keys(totals).forEach(function (suit) { best = Math.max(best, totals[suit]); });
    same = hand && hand.length === 3 && hand[0].rank === hand[1].rank && hand[1].rank === hand[2].rank;
    if (same) { return hand[0].rank === 'A' ? 31 : 30.5; }
    return best;
  }
  return { value: value, cardValue: cardValue };
};
