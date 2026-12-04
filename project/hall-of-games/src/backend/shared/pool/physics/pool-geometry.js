// Beschreibt ausschließlich die sichtbare Tischgeometrie in Spielmetern.
(function () {
  var W = 2.540, FELT = [91, 95, 1107, 552], SCALE = W / (FELT[2] - FELT[0]), H = (FELT[3] - FELT[1]) * SCALE, R = .028575 * 1.15, M = .170;
  function pixel(x, y) { return [(x - FELT[0]) * SCALE, (FELT[3] - y) * SCALE]; }
  function point(value) { return pixel(value[0], value[1]); }
  function line(value) { var one = pixel(value[0], value[1]), two = pixel(value[2], value[3]); return [one[0], one[1], two[0], two[1]]; }
  function pocket(value) { var at = pixel(value[0], value[1]); return [at[0], at[1], value[2] * SCALE]; }
  function host() { return typeof window === 'undefined' ? HOG : window; }
  var GEO = { image: { width: 1199, height: 675, felt: FELT, scale: SCALE }, width: W, height: H, radius: R, mass: M, inertia: .4 * M * R * R, cue: { x: W / 4, y: H / 2 }, foot: { x: W * .75, y: H / 2 }, headString: W / 4, cornerMouth: .1167, sideMouth: .160, tipRadius: 0, rack: [[1], [2, 3], [4, 8, 5], [6, 9, 10, 11], [12, 13, 14, 15, 7]] };
  GEO.pockets = [[83,560,35],[600,570,39],[1116,560,35],[83,87,35],[600,76,39],[1116,87,35]].map(pocket);
  GEO.rails = [[125,95,568,95],[632,95,1073,95],[125,552,568,552],[632,552,1073,552],[91,127,91,519],[1107,127,1107,519]].map(line);
  GEO.tips = [[125,95],[91,127],[568,95],[632,95],[1073,95],[1107,127],[125,552],[91,519],[568,552],[632,552],[1073,552],[1107,519]].map(point);
  GEO.jaws = [[125,95,91,72],[91,127,68,93],[568,95,584,72],[632,95,616,72],[1073,95,1107,72],[1107,127,1130,93],[125,552,91,575],[91,519,68,553],[568,552,584,575],[632,552,616,575],[1073,552,1107,575],[1107,519,1130,553]].map(line);
  host().HogPoolGeometry = { geometry: function () { return GEO; } };
  if (typeof window === 'undefined') { HOG.game.poolGeometry = host().HogPoolGeometry; }
}());
