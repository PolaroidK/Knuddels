// Gemessene Zellmitten und Routenmittellinien der vollständig gerenderten Brettableitung V5.
(function () {
  var paths = {
    3: { to: 22, type: 'ladder', points: [[27.9,86.5],[20.0,70.0]] },
    18: { to: 46, type: 'ladder', points: [[32.3,77.3],[53.8,53.3]] },
    41: { to: 79, type: 'ladder', points: [[11.9,51.9],[21.6,27.5]] },
    71: { to: 92, type: 'ladder', points: [[88.8,28.0],[80.1,11.1]] },
    17: { to: 6, type: 'chute', points: [[37.5,79.3],[39.3,78.8],[40.3,81.0],[40.3,83.3],[43.1,84.4],[46.4,85.1],[49.1,86.4],[50.1,88.4],[52.5,89.4],[54.5,90.7],[54.3,91.7]] },
    48: { to: 26, type: 'chute', points: [[71.3,55.9],[70.2,54.0],[69.2,56.3],[69.7,58.7],[71.3,60.5],[70.8,63.0],[68.7,65.0],[65.0,65.5],[61.7,66.8],[58.4,68.6],[55.4,69.7],[54.0,71.1],[54.2,72.3],[55.0,73.0]] },
    74: { to: 53, type: 'chute', points: [[63.5,28.7],[65.2,27.7],[66.6,29.8],[65.9,32.3],[64.1,34.3],[63.9,36.1],[66.2,37.5],[68.8,38.3],[70.4,40.7],[70.6,43.0],[69.2,45.3],[68.8,47.1],[70.0,48.7]] },
    97: { to: 76, type: 'chute', points: [[38.1,12.0],[39.7,12.4],[39.3,14.5],[37.6,16.4],[38.4,18.1],[40.6,19.3],[43.2,20.6],[45.7,21.5],[47.1,23.1],[47.1,24.6],[45.5,26.6],[44.7,28.7],[46.0,31.0]] }
  };
  function point(position) {
    if (!position) { return { x: 9.8, y: 94.5 }; }
    var row = Math.floor((position - 1) / 10), slot = (position - 1) % 10, column = row % 2 ? 9 - slot : slot;
    return { x: 11.98 + column * 8.48, y: 88.25 - row * 8.48 };
  }
  function route(from) {
    var path = paths[from]; if (!path) { return null; }
    return { from: Number(from), to: path.to, type: path.type, points: [point(Number(from))].concat(path.points.map(function (pair) { return { x: pair[0], y: pair[1] }; }), [point(path.to)]) };
  }
  function along(points, progress) {
    var lengths = [], total = 0, index, distance;
    for (index = 1; index < points.length; index++) { distance = Math.sqrt(Math.pow(points[index].x - points[index - 1].x, 2) + Math.pow(points[index].y - points[index - 1].y, 2)); lengths.push(distance); total += distance; }
    distance = Math.max(0, Math.min(1, progress)) * total;
    for (index = 0; index < lengths.length; index++) {
      if (distance <= lengths[index] || index === lengths.length - 1) { var t = lengths[index] ? Math.min(1, distance / lengths[index]) : 1; return { x: points[index].x + (points[index + 1].x - points[index].x) * t, y: points[index].y + (points[index + 1].y - points[index].y) * t }; }
      distance -= lengths[index];
    }
    return points[points.length - 1];
  }
  window.HogLeiterGeometry = { point: point, route: route, along: along, routes: function () { return Object.keys(paths).map(route); } };
}());
