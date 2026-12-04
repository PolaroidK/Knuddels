// Bewertet dieselben Kontaktflächen wie Menschen und wählt Richtung, Kraft sowie freie Ablage selbst.
HOG.game.createTowerComputer = function (physics) {
  function legal(game, block) { var top = game.blocks.reduce(function (value, entry) { return Math.max(value, entry.layer); }, 0); return block.layer < top && game.blocks.filter(function (entry) { return entry.layer === block.layer; }).length > 1; }
  function freeTargets(blocks) {
    var top = blocks.reduce(function (value, entry) { return Math.max(value, entry.layer); }, 0), filled = blocks.filter(function (entry) { return entry.layer === top; }).map(function (entry) { return entry.slot; }), layer = filled.length === 3 ? top + 1 : top;
    return [0, 1, 2].filter(function (slot) { return layer !== top || filled.indexOf(slot) === -1; }).map(function (slot) { return { layer:layer, slot:slot }; });
  }
  function choose(game, level) {
    var moves = [], force = level === 'easy' ? .72 : level === 'hard' ? .42 : .55;
    game.blocks.filter(function (block) { return legal(game, block); }).forEach(function (block) {
      [-1, 1].forEach(function (direction) {
        var remaining = game.blocks.filter(function (entry) { return entry.id !== block.id; }), pull = physics.evaluate(remaining, game.physicsState);
        if (!pull.stable) { return; }
        freeTargets(remaining).forEach(function (target) { moves.push({ blockId:block.id, direction:direction, force:force, layer:target.layer, slot:target.slot, score:pull.margin - Math.abs(block.slot - 1) * .02 - force * .012 }); });
      });
    });
    moves.sort(function (left, right) { return right.score - left.score || left.blockId.localeCompare(right.blockId) || left.slot - right.slot || left.direction - right.direction; });
    return moves.length ? (level === 'easy' && moves.length > 2 ? moves[2] : moves[0]) : null;
  }
  return { choose:choose };
};
