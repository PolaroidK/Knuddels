// Beschreibt die gemeinsame, serverautoritative Geometrie des Knuddelturms.
HOG.game.towerGeometry = (function () {
  // Drei Querklötze plus zwei minimale Fugen müssen exakt eine Längsseite ergeben.
  var LENGTH = 3, GAP = .045, WIDTH = (LENGTH - 2 * GAP) / 3, HEIGHT = .56, SLOT = WIDTH + GAP;
  function orientation(layer) { return layer % 2 === 0 ? 'x' : 'z'; }
  // position ist stets die geometrische Klotzmitte und wird vom WebGL-Renderer unverändert verwendet.
  function position(layer, slot) {
    var along = (slot - 1) * SLOT, axis = orientation(layer);
    return { x: axis === 'z' ? along : 0, y: HEIGHT / 2 + layer * (HEIGHT + GAP), z: axis === 'x' ? along : 0 };
  }
  function block(id, layer, slot) { return { id: id, layer: layer, slot: slot, orientation: orientation(layer), position: position(layer, slot) }; }
  function tower(layers) {
    var blocks = [], layer, slot;
    for (layer = 0; layer < layers; layer += 1) { for (slot = 0; slot < 3; slot += 1) { blocks.push(block('tower-' + layer + '-' + slot, layer, slot)); } }
    return blocks;
  }
  return { LENGTH: LENGTH, WIDTH: WIDTH, HEIGHT: HEIGHT, GAP: GAP, orientation: orientation, position: position, block: block, tower: tower };
}());
