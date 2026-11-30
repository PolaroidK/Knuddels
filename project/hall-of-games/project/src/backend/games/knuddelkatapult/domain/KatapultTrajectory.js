// Punktvorschau mit derselben Integration und Kollisionsgeometrie wie der spätere Wurf.
(function (root) {
  function trace(angle, power, obstacles) {
    var B = root.HogKatapultBodies, radians = angle * Math.PI / 180, points = [];
    if (!Number.isFinite(angle) || !Number.isFinite(power) || power < 15 || power > 100 || angle < 5 || angle > 70) { return points; }
    var ball = B.create({ id: 'preview', material: 'bird', x: B.sling.x, y: B.sling.y, radius: 21,
      vx: Math.cos(radians) * power * B.launchSpeed, vy: -Math.sin(radians) * power * B.launchSpeed });
    var active = (obstacles || []).filter(function (b) { return !b.removed; });
    for (var tick = 1; tick <= 384; tick += 1) {
      B.advance(ball);
      var hit = active.some(function (b) { return !!root.HogKatapultContacts.between(ball, b); });
      if (ball.x > B.width - ball.radius || ball.y > B.ground - ball.radius || ball.y < ball.radius) { break; }
      if (tick % 8 === 0 || hit) { points.push({ x: ball.x, y: ball.y }); }
      if (hit) { break; }
    }
    return points;
  }
  root.HogKatapultTrajectory = { trace: trace };
}(typeof window === 'undefined' ? HOG.game : window));
