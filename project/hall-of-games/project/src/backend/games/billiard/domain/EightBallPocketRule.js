// Regelvariante: Die Acht muss gegenüber dem zuletzt versenkten eigenen Ball fallen.
HOG.game.updateEightTarget = function (game, playerId, shot, group) {
  var index, ball, pocket, opposite = [5, 4, 3, 2, 1, 0];
  if (!game.oppositeEight || !group) { return; }
  for (index = shot.pocketed.length - 1; index >= 0; index -= 1) {
    ball = shot.pocketed[index]; pocket = shot.pockets && Number(shot.pockets[ball]);
    if (HOG.game.poolGroupOf(ball) === group && isFinite(pocket) && pocket >= 0 && pocket < opposite.length) { game.eightTargets[String(playerId)] = opposite[pocket]; return; }
  }
};
HOG.game.eightPocketMatches = function (game, playerId, shot, group, before) {
  return !game.oppositeEight || !group || before !== 0 || game.eightTargets[String(playerId)] === Number(shot.pockets && shot.pockets[8]);
};
