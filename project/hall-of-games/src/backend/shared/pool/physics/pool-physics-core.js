// Deterministischer 8-Ball-Kern. Meter, feste 1-ms-Schritte, keine Zufallsquelle.
(function () {
  function host() { return typeof window === 'undefined' ? HOG : window; }
  var GEO = host().HogPoolGeometry.geometry(), DT = .001, W = GEO.width, H = GEO.height, R = GEO.radius, R2 = 4 * R * R, M = GEO.mass, G = 9.81, EPS = .000001, COLLISION_PASSES = 24, COLLISION_SETTLE_EPS = .00001;
  function len(x, y) { return Math.sqrt(x * x + y * y); }
  function cap(value, low, high) { return Math.max(low, Math.min(high, value)); }
  function speed(ball) { return len(ball.vx, ball.vy); }
  function rest(ball) { return ball.out || (speed(ball) < .005 && Math.abs(ball.wx) < .005 && Math.abs(ball.wy) < .005 && Math.abs(ball.wz) < .005); }
  function zero(ball) { ball.vx = 0; ball.vy = 0; ball.wx = 0; ball.wy = 0; ball.wz = 0; }
  function clone(ball) { return { id: ball.id, x: ball.x, y: ball.y, vx: ball.vx || 0, vy: ball.vy || 0, wx: ball.wx || 0, wy: ball.wy || 0, wz: ball.wz || 0, out: !!ball.out }; }
  function emit(callback, type, one, two, value) { if (callback) { callback(type, one, two, value || 0); } }
  function cloth(ball, dt) {
    var ux = ball.vx - R * ball.wy, uy = ball.vy + R * ball.wx, slip = len(ux, uy), velocity = speed(ball), use, ax, ay, roll;
    if (slip > EPS) { use = Math.min(dt, slip / (3.5 * .20 * G)); ax = -.20 * G * ux / slip; ay = -.20 * G * uy / slip; ball.vx += ax * use; ball.vy += ay * use; ball.wx -= 2.5 * .20 * G * uy * use / (R * slip); ball.wy += 2.5 * .20 * G * ux * use / (R * slip); if (use < dt) { cloth(ball, dt - use); return; } }
    else if (velocity > EPS) { roll = Math.max(0, velocity - (.15 + .45 * velocity) * dt); ball.vx *= roll / velocity; ball.vy *= roll / velocity; ball.wy = ball.vx / R; ball.wx = -ball.vy / R; }
    ball.wz = ball.wz > 0 ? Math.max(0, ball.wz - 30 * dt) : Math.min(0, ball.wz + 30 * dt); if (rest(ball)) { zero(ball); }
  }
  function inHole(ball, callback) { var index, hole, dx, dy; for (index = 0; index < GEO.pockets.length; index += 1) { hole = GEO.pockets[index]; dx = ball.x - hole[0]; dy = ball.y - hole[1]; if (dx * dx + dy * dy <= hole[2] * hole[2]) { ball.out = true; zero(ball); emit(callback, 'pocket', ball, index, 0); return true; } } return false; }
  function legalPlacement(balls, x, y) {
    var index, ball, dx, dy, minimum = 2 * R + .001;
    if (x < R || x > W - R || y < R || y > H - R) { return false; }
    for (index = 0; index < balls.length; index += 1) { ball = balls[index]; if (ball.id !== 'cue' && !ball.out) { dx = ball.x - x; dy = ball.y - y; if (len(dx, dy) < minimum) { return false; } } }
    return true;
  }
  function rail(ball, nx, ny, callback, type) {
    var normal = ball.vx * nx + ball.vy * ny, tx = -ny, ty = nx, restitution, impulse, tangent, limit;
    if (normal >= 0) { return; } restitution = Math.max(.60, .86 - .04 * Math.abs(normal)); impulse = -(1 + restitution) * M * normal; ball.vx += impulse * nx / M; ball.vy += impulse * ny / M;
    tangent = ball.vx * tx + ball.vy * ty + R * ball.wz; limit = .15 * impulse; tangent = cap(-tangent * M / 3.5, -limit, limit); ball.vx += tangent * tx / M; ball.vy += tangent * ty / M; ball.wz += tangent / (.4 * M * R); emit(callback, type, ball, null, Math.abs(normal));
  }
  function segment(ball, line, callback, type) {
    var dx = line[2] - line[0], dy = line[3] - line[1], span = dx * dx + dy * dy, at = cap(((ball.x - line[0]) * dx + (ball.y - line[1]) * dy) / span, 0, 1), px = line[0] + dx * at, py = line[1] + dy * at, nx = ball.x - px, ny = ball.y - py, distance = len(nx, ny);
    if (distance >= R || distance < EPS) { return; } nx /= distance; ny /= distance; ball.x = px + nx * R; ball.y = py + ny * R; rail(ball, nx, ny, callback, type || 'ball-rail');
  }
  function tip(ball, point, callback) { var nx = ball.x - point[0], ny = ball.y - point[1], distance = len(nx, ny), edge = R + GEO.tipRadius; if (distance >= edge || distance < EPS) { return; } nx /= distance; ny /= distance; ball.x = point[0] + nx * edge; ball.y = point[1] + ny * edge; rail(ball, nx, ny, callback, 'ball-tip'); }
  function hit(a, b, callback) {
    var dx = b.x - a.x, dy = b.y - a.y, distance2, distance, nx, ny, overlap, normal, impulse, tx, ty, tangent, limit, separating;
    if (a.out || b.out) { return false; } distance2 = dx * dx + dy * dy; if (distance2 >= R2) { return false; }
    if (distance2 < EPS * EPS) { separating = len(a.vx - b.vx, a.vy - b.vy); if (separating > EPS) { nx = (a.vx - b.vx) / separating; ny = (a.vy - b.vy) / separating; } else { nx = String(a.id) < String(b.id) ? 1 : -1; ny = 0; } distance = 0; } else { distance = Math.sqrt(distance2); nx = dx / distance; ny = dy / distance; }
    overlap = (2 * R - distance) / 2; a.x -= nx * overlap; a.y -= ny * overlap; b.x += nx * overlap; b.y += ny * overlap;
    normal = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny; if (normal >= 0) { return overlap > COLLISION_SETTLE_EPS; } impulse = -(1 + .94) * M * normal / 2; a.vx -= impulse * nx / M; a.vy -= impulse * ny / M; b.vx += impulse * nx / M; b.vy += impulse * ny / M;
    tx = -ny; ty = nx; tangent = (b.vx - a.vx) * tx + (b.vy - a.vy) * ty + R * (a.wz + b.wz); limit = .05 * impulse; tangent = cap(-tangent * M / 7, -limit, limit); a.vx -= tangent * tx / M; a.vy -= tangent * ty / M; b.vx += tangent * tx / M; b.vy += tangent * ty / M; a.wz += tangent / (.4 * M * R); b.wz += tangent / (.4 * M * R); emit(callback, 'ball-ball', a, b, Math.abs(normal)); return overlap > COLLISION_SETTLE_EPS;
  }
  function move(ball, dt, callback) { var velocity = speed(ball), scale, index; if (ball.out || rest(ball)) { return; } if (velocity > 15) { scale = 15 / velocity; ball.vx *= scale; ball.vy *= scale; } ball.x += ball.vx * dt; ball.y += ball.vy * dt; if (inHole(ball, callback)) { return; } for (index = 0; index < GEO.rails.length; index += 1) { segment(ball, GEO.rails[index], callback); } for (index = 0; index < GEO.tips.length; index += 1) { tip(ball, GEO.tips[index], callback); } for (index = 0; index < GEO.jaws.length; index += 1) { segment(ball, GEO.jaws[index], callback, 'ball-tip'); } cloth(ball, dt); }
  function step(balls, callback, dt) { var index, other, pass, collided; dt = dt || DT; for (index = 0; index < balls.length; index += 1) { move(balls[index], dt, callback); } for (pass = 0; pass < COLLISION_PASSES; pass += 1) { collided = false; for (index = 0; index < balls.length; index += 1) { for (other = index + 1; other < balls.length; other += 1) { if (hit(balls[index], balls[other], callback)) { collided = true; } } } if (!collided) { break; } } }
  function launch(ball, shot) { var power = cap(shot.power || 0, 0, 100) / 100, dx = shot.dx || 1, dy = shot.dy || 0, normal = len(dx, dy), sx = shot.spinX || 0, sy = shot.spinY || 0, spin = len(sx, sy), velocity, a, b; if (normal < EPS) { dx = 1; dy = 0; } else { dx /= normal; dy /= normal; } if (spin > 1) { sx /= spin; sy /= spin; } velocity = 8.8 * power; a = sx * .5 * R; b = sy * .5 * R; ball.vx = dx * velocity; ball.vy = dy * velocity; ball.wx = -2.5 * velocity * b * dy / (R * R); ball.wy = 2.5 * velocity * b * dx / (R * R); ball.wz = 2.5 * velocity * a / (R * R); }
  function checksum(balls) { var index, ball, total = 0; for (index = 0; index < balls.length; index += 1) { ball = balls[index]; total = (total * 31 + Math.floor(ball.x * 10000) + Math.floor(ball.y * 10000) + (ball.out ? 17 : 0)) | 0; } return total; }
  function still(balls) { var index; for (index = 0; index < balls.length; index += 1) { if (!rest(balls[index])) { return false; } } return true; }
  host().HogPoolPhysicsCore = { geometry: function () { return GEO; }, dt: DT, clone: clone, step: step, launch: launch, checksum: checksum, still: still, legalPlacement: legalPlacement };
  if (typeof window === 'undefined') { HOG.game.poolPhysics = host().HogPoolPhysicsCore; }
}());
