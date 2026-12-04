// Baut Spielwelt und Vorschaugeometrie aus derselben unveränderlichen Leveldefinition.
(function (root) {
  function layout(id) {
    var B = root.HogKatapultBodies, level = root.HogKatapultLevelCatalog.get(id), next = 0;
    var list = [B.create({ id: 'ground', x: 600, y: 540, width: 1800, height: 120, material: 'stone', fixed: true })];
    level.pieces.forEach(function (piece) {
      if (piece[0] === 'target') {
        list.push(B.create({ id: 'target-' + piece[3], x: piece[1], y: piece[2], radius: 24, material: 'target', colour: piece[3] }));
      } else {
        list.push(B.create({ id: 'block-' + next++, x: piece[1], y: piece[2], width: piece[3], height: piece[4], material: piece[0], fixed: piece[5] === true }));
      }
    });
    return { bodies: list, time: 0, level: level };
  }
  function create(id) {
    var world = layout(id);
    for (var i = 0; i < 360; i += 1) { root.HogKatapultSolver.step(world); }
    return world;
  }
  root.HogKatapultLevel = { create: create, layout: layout, colours: ['blue', 'orange', 'purple', 'turquoise'] };
}(typeof window === 'undefined' ? HOG.game : window));
