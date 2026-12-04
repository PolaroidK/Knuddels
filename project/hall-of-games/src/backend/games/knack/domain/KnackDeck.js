// Erzeugt ausschließlich das französische 32er-Blatt für Knack.
HOG.game.createKnackDeck = function (random) {
  var suits = ['H', 'D', 'S', 'C'], ranks = ['7', '8', '9', '10', 'J', 'Q', 'K', 'A'], roll = random || ((HOG.core && HOG.core.random && HOG.core.random.next) || function () { return 0.5; });
  function cards() {
    var result = [];
    suits.forEach(function (suit) { ranks.forEach(function (rank) { result.push({ id: suit + '-' + rank, suit: suit, rank: rank }); }); });
    return result;
  }
  function shuffle(input) {
    var result = input.slice(), index, target, card;
    for (index = result.length - 1; index > 0; index -= 1) { target = Math.floor(roll() * (index + 1)); card = result[index]; result[index] = result[target]; result[target] = card; }
    return result;
  }
  return { cards: cards, shuffle: shuffle, suits: suits, ranks: ranks };
};
