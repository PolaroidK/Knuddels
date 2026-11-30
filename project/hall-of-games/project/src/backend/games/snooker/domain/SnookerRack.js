// Erstellt den Snooker-Kugelsatz samt fester Farbspots auf der gemeinsamen Tischgeometrie.
(function () {
  var COLORS = ['yellow', 'green', 'brown', 'blue', 'pink', 'black'], POINTS = { yellow: 2, green: 3, brown: 4, blue: 5, pink: 6, black: 7 };
  function red(id) { return String(id).indexOf('red-') === 0; }
  function create() {
    var geo = HOG.game.poolPhysics.geometry(), balls = [{ id: 'cue', x: geo.headString - geo.radius * 3, y: geo.cue.y - geo.radius * 2, out: false }], row, column, serial = 1, spacing = geo.radius * 2.04;
    // Der Pool-Anstoßpunkt ist beim Snooker bereits vom braunen Farbspot belegt.
    function add(id, x, y) { balls.push({ id: id, x: x, y: y, out: false }); }
    add('yellow', geo.headString, geo.height * .27); add('green', geo.headString, geo.height * .73); add('brown', geo.headString, geo.height / 2);
    add('blue', geo.width / 2, geo.height / 2); add('pink', geo.foot.x - .13, geo.height / 2); add('black', geo.foot.x + .37, geo.height / 2);
    for (row = 0; row < 5; row += 1) { for (column = 0; column <= row; column += 1) { add('red-' + serial++, geo.foot.x + row * Math.sqrt(3) * geo.radius, geo.height / 2 + (column - row / 2) * spacing); } }
    return { balls: balls };
  }
  HOG.game.snookerColors = COLORS;
  HOG.game.snookerPoints = function (id) { return red(id) ? 1 : POINTS[id] || 0; };
  HOG.game.isSnookerRed = red;
  HOG.game.createSnookerBoard = create;
}());
