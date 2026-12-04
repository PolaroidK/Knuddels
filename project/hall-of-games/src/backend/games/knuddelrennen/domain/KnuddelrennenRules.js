// Enthält die unveränderlichen Bahnlängen und die Würfelwahrscheinlichkeiten.
HOG.game.createKnuddelrennenRules = function () {
  // Zwei Trefferfelder je Würfelkombination: jede Bahn benötigt im Mittel gleich viele Würfe.
  var lengths = { 2: 2, 3: 4, 4: 6, 5: 8, 6: 10, 7: 12, 8: 10, 9: 8, 10: 6, 11: 4, 12: 2 };
  var ways = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };
  function lane(sum) { return Number(sum) >= 2 && Number(sum) <= 12 ? Number(sum) : null; }
  return {
    sums: Object.keys(lengths).map(Number),
    length: function (sum) { return lengths[lane(sum)] || 0; },
    chance: function (sum) { return ways[lane(sum)] || 0; },
    available: function (game) { return this.sums.filter(function (sum) { return !game.lanes[sum]; }); },
    isComplete: function (player) { return !!player.lane && player.position >= lengths[player.lane]; }
  };
};
