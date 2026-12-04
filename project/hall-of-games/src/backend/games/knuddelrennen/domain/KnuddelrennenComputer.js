// Wählt Bahnen ausschließlich über die autoritativen Regeln; drei Stufen bleiben nachvollziehbar.
HOG.game.createKnuddelrennenComputer = function (rules) {
  function score(sum) { return rules.chance(sum) * 10 - rules.length(sum); }
  function chooseLane(match, game, player, level) {
    var lanes = rules.available(game).sort(function (left, right) { return score(right) - score(left); });
    if (level === 'easy') { return match.chooseLane(player.id, lanes[lanes.length - 1]); }
    if (level === 'medium' && lanes.length > 1) { return match.chooseLane(player.id, lanes[Math.min(1, lanes.length - 1)]); }
    return match.chooseLane(player.id, lanes[0]);
  }
  return { draft: chooseLane, roll: function (match, player) { return match.roll(player.id); } };
};
