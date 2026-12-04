// Beschreibt ausschließlich die feste Geometrie des Mühlebretts.
HOG.game.createKnuddelmuehleGeometry = function () {
  var neighbours = [], mills = [], ring, position, point;
  for (point = 0; point < 24; point += 1) { neighbours[point] = []; }
  function connect(first, second) { neighbours[first].push(second); neighbours[second].push(first); }
  for (ring = 0; ring < 3; ring += 1) {
    for (position = 0; position < 8; position += 1) { connect(ring * 8 + position, ring * 8 + ((position + 1) % 8)); }
    [[0, 1, 2], [2, 3, 4], [4, 5, 6], [6, 7, 0]].forEach(function (line) { mills.push(line.map(function (item) { return ring * 8 + item; })); });
  }
  [1, 3, 5, 7].forEach(function (middle) { connect(middle, middle + 8); connect(middle + 8, middle + 16); mills.push([middle, middle + 8, middle + 16]); });
  return { neighbours: neighbours, mills: mills, name: function (point) {
    var places = ['oben links', 'oben Mitte', 'oben rechts', 'rechts Mitte', 'unten rechts', 'unten Mitte', 'unten links', 'links Mitte'];
    return 'Punkt ' + places[point % 8] + ', Ring ' + ['außen', 'Mitte', 'innen'][Math.floor(point / 8)];
  } };
};
