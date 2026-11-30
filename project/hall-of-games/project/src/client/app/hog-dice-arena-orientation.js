// Rotationszustand und kürzester, stetiger Übergang zur verbindlichen Ergebnisfläche.
(function (root) {
  'use strict';
  var math = root.HogDice3DMath;
  function quaternion(m) {
    var trace = m[0][0] + m[1][1] + m[2][2], q = [0, 0, 0, 0], s, i, j, k;
    if (trace > 0) {
      s = Math.sqrt(trace + 1) * 2;
      return [(m[2][1] - m[1][2]) / s, (m[0][2] - m[2][0]) / s, (m[1][0] - m[0][1]) / s, s / 4];
    }
    i = m[1][1] > m[0][0] ? 1 : 0; if (m[2][2] > m[i][i]) { i = 2; }
    j = (i + 1) % 3; k = (i + 2) % 3; s = Math.sqrt(1 + m[i][i] - m[j][j] - m[k][k]) * 2;
    q[i] = s / 4; q[j] = (m[j][i] + m[i][j]) / s; q[k] = (m[k][i] + m[i][k]) / s; q[3] = (m[k][j] - m[j][k]) / s;
    return q;
  }
  function matrix(q) {
    var x = q[0], y = q[1], z = q[2], w = q[3];
    return [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
      [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
      [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]];
  }
  function approach(current, target, step) {
    var a = quaternion(current), b = quaternion(target), dot = a.reduce(function (sum, n, i) { return sum + n * b[i]; }, 0);
    if (dot < 0) { b = b.map(function (n) { return -n; }); dot = -dot; }
    var angle = Math.acos(Math.min(1, dot)), fraction = Math.min(1, step / Math.max(.000001, angle * 2));
    if (fraction === 1) { return { rotation: target, done: true }; }
    var sin = Math.sin(angle), left = sin > .00001 ? Math.sin((1 - fraction) * angle) / sin : 1 - fraction;
    var right = sin > .00001 ? Math.sin(fraction * angle) / sin : fraction;
    return { rotation: matrix(a.map(function (n, i) { return n * left + b[i] * right; })), done: false };
  }
  function spin(rotation, angular, dt) {
    return math.mul(math.rx(angular[0] * dt), math.mul(math.ry(angular[1] * dt), math.mul(math.rz(angular[2] * dt), rotation)));
  }
  function target(value, yaw) { return math.mul(math.ry(yaw), root.HogDice3DScene.baseFor(value)); }
  root.HogDiceArenaOrientation = { spin: spin, approach: approach, target: target };
}(window));
