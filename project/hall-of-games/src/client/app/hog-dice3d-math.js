(function (root) {
  function mul(a, b) {
    var r = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], i, j, k;
    for (i = 0; i < 3; i++) for (j = 0; j < 3; j++) for (k = 0; k < 3; k++) r[i][j] += a[i][k] * b[k][j];
    return r;
  }
  function rx(a) { var c = Math.cos(a), s = Math.sin(a); return [[1, 0, 0], [0, c, -s], [0, s, c]]; }
  function ry(a) { var c = Math.cos(a), s = Math.sin(a); return [[c, 0, s], [0, 1, 0], [-s, 0, c]]; }
  function rz(a) { var c = Math.cos(a), s = Math.sin(a); return [[c, -s, 0], [s, c, 0], [0, 0, 1]]; }
  function apply(m, v) {
    return [m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
            m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
            m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2]];
  }
  function matrix3d(m, tx, ty, tz) {
    return 'matrix3d(' + [m[0][0], m[1][0], m[2][0], 0, m[0][1], m[1][1], m[2][1], 0,
      m[0][2], m[1][2], m[2][2], 0, tx, ty, tz, 1].map(function (n) { return +n.toFixed(5); }).join(',') + ')';
  }
  function mulberry32(a) {
    a = a >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Der Renderer kann ohne Spieladapter das gemeinsame Standardset auflösen.
  root.HogDiceAssetPath = function (config, colour, face) { return config.basePath + config.prefix + colour + '-' + face + (config.ext || '.png'); };

  root.HogDice3DMath = { mul:mul, rx:rx, ry:ry, rz:rz, apply:apply, matrix3d:matrix3d, mulberry32:mulberry32 };
})(typeof window !== 'undefined' ? window : this);
