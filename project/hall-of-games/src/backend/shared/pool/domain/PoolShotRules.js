// Reine 8-Ball-Regeln; keine Knuddels- oder Physikabhängigkeit.
HOG.game.poolGroupOf = function (ball) { return ball >= 1 && ball <= 7 ? 'voll' : ball >= 9 && ball <= 15 ? 'halb' : null; };
HOG.game.evaluatePoolShot = function (state, shot) {
  var first = shot.firstBall, group = state.group, legal, rules = state.rules || {};
  if (state.breakShot) {
    if (shot.scratch) { return 'Weiße versenkt'; }
    if (!first) { return 'keine Kugel getroffen'; }
    return '';
  }
  if (shot.scratch) { return 'Weiße versenkt'; }
  if (!first) { return 'keine Kugel getroffen'; }
  legal = group ? state.remaining === 0 ? first === 8 : HOG.game.poolGroupOf(first) === group : first !== 8;
  if (!legal) { return 'falsche Kugel zuerst getroffen'; }
  if (rules.allFouls !== false && !shot.pocketed.length && !shot.railBalls.length) { return 'keine Kugel an der Bande'; }
  return '';
};
HOG.game.poolFoulReason = function (group, remaining, breakShot, shot, rules) {
  return HOG.game.evaluatePoolShot({ group: group, remaining: remaining, breakShot: breakShot, rules: rules }, shot);
};
