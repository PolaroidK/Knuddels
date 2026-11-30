// Der Computer besitzt beim Leiterspiel keine Wahl und loest nur den erlaubten Wurf aus.
HOG.game.createKnuddelleiterComputer = function () {
  return { roll: function (match, player) { return match.roll(player.id); } };
};
