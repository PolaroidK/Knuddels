// Definiert unveraenderlich alle Leitern und Rutschwege des gemeinsamen Bretts.
HOG.game.createKnuddelleiterBoard = function () {
  var routes = { 3: 22, 18: 46, 41: 79, 71: 92, 17: 6, 48: 26, 74: 53, 97: 76 };
  function route(position) {
    var target = routes[position];
    if (!target) { return null; }
    return { from: position, to: target, type: target > position ? 'ladder' : 'chute' };
  }
  return { finish: 100, route: route, routes: function () { return Object.keys(routes).map(function (from) { return route(Number(from)); }); } };
};
