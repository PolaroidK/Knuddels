// Hält den serverseitigen Tischstand, ohne Stöße oder Physik zu berechnen.
HOG.game.createPoolBoard = function (random) {
  var roll = random || HOG.core.random, geometry = HOG.game.poolPhysics.geometry(), balls = [{ id: 'cue', x: geometry.cue.x, y: geometry.cue.y, out: false }], rack = [[], [], [], [], []], solids = [1,2,3,4,5,6,7], stripes = [9,10,11,12,13,14,15], all, row, column, number, solidCorner, stripeCorner, gap = .0001;
  function take(list) { return list.splice(roll.index(list.length), 1)[0]; }
  function any() { all = solids.concat(stripes); number = all[roll.index(all.length)]; if (number < 8) { solids.splice(solids.indexOf(number), 1); } else { stripes.splice(stripes.indexOf(number), 1); } return number; }
  solidCorner = take(solids); stripeCorner = take(stripes);
  rack[0] = [any()]; rack[1] = [any(), any()]; rack[2] = [any(), 8, any()]; rack[3] = [any(), any(), any(), any()]; rack[4] = [solidCorner, any(), any(), any(), stripeCorner];
  for (row = 0; row < rack.length; row += 1) { for (column = 0; column < rack[row].length; column += 1) { number = rack[row][column]; balls.push({ id: number, x: geometry.foot.x + row * (Math.sqrt(3) * geometry.radius + gap), y: geometry.foot.y - row * geometry.radius + column * geometry.radius * 2, out: false }); } }
  return { balls: balls };
};
HOG.game.poolBallPlacementLegal = function (board, x, y) { return HOG.game.poolPhysics.legalPlacement(board.balls, x, y); };
HOG.game.beginPoolShot = function (game, shot) { game.pendingShot = shot; game.pendingSimulation = null; game.rolling = true; };
HOG.game.clearPoolShot = function (game) { game.pendingShot = null; game.pendingSimulation = null; };
