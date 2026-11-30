// Verwaltet die Rangfolge, wenn eine Partie bis zum letzten Platz läuft.
HOG.game.createKnuddelAergereDichNichtPlacements = function () {
  function ranking(game) { return game.players.filter(function (entry) { return entry.place; }).sort(function (left, right) { return left.place - right.place; }); }
  return { assign: function (game, entry) { entry.place = ranking(game).length + 1; return ranking(game); } };
};
