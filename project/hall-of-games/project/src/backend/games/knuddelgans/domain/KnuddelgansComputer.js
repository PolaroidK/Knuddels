// Beim Gänsespiel entscheidet der Computer nur den erlaubten serverseitigen Wurf.
HOG.game.createKnuddelgansComputer = function () {
  return { roll: function (match, player) { return match.roll(player.id); } };
};
