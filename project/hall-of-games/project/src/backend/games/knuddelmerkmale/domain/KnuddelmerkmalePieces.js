// Beschreibt die 16 eindeutigen Quarto-Figuren ohne UI- oder Transportwissen.
HOG.game.createKnuddelmerkmalePieces = function () {
  var traits = ['hell', 'hoch', 'rund', 'voll'];
  function all() { var list = [], value; for (value = 0; value < 16; value += 1) { list.push({ id: value, traits: traits.filter(function (trait, index) { return !!(value & (1 << index)); }) }); } return list; }
  function shared(ids) { var pieces = all(), values = ids.map(function (id) { return pieces[id]; }); return traits.filter(function (trait) { return values.every(function (piece) { return piece.traits.indexOf(trait) !== -1; }) || values.every(function (piece) { return piece.traits.indexOf(trait) === -1; }); }); }
  return { all: all, traits: traits, shared: shared, lines: [[0, 1, 2, 3], [4, 5, 6, 7], [8, 9, 10, 11], [12, 13, 14, 15], [0, 4, 8, 12], [1, 5, 9, 13], [2, 6, 10, 14], [3, 7, 11, 15], [0, 5, 10, 15], [3, 6, 9, 12]] };
};
