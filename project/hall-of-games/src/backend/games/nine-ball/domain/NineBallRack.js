// Erzeugt ausschließlich das regelkonforme 9-Ball-Diamantrack.
HOG.game.createNineBallBoard = function (random) {
  var roll = random || HOG.core.random, geometry = HOG.game.poolPhysics.geometry(), spacing = Math.sqrt(3) * geometry.radius + .0001, remaining = [2, 3, 4, 5, 6, 7, 8], layout = [[1], [0, 0], [0, 9, 0], [0, 0], [0]], balls = [{ id: 'cue', x: geometry.cue.x, y: geometry.cue.y, out: false }], row, column, number;
  function take() { return remaining.splice(roll.index(remaining.length), 1)[0]; }
  for (row = 0; row < layout.length; row += 1) {
    for (column = 0; column < layout[row].length; column += 1) {
      number = layout[row][column] || take();
      balls.push({ id: number, x: geometry.foot.x + row * spacing, y: geometry.foot.y - row * geometry.radius + column * geometry.radius * 2, out: false });
    }
  }
  return { balls: balls };
};
