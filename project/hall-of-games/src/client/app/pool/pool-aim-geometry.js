// Berechnet ausschließlich den ersten geometrischen Kontakt und kurze Auslaufrichtungen.
(function () {
  function unit(x, y) { var length = Math.sqrt(x * x + y * y); return length > .000001 ? { x: x / length, y: y / length } : null; }
  function at(from, direction, distance) { return { x: from.x + direction.x * distance, y: from.y + direction.y * distance }; }
  function wall(from, direction, geometry, limit) {
    var radius = geometry.radius, candidates = [limit];
    if (direction.x > .000001) { candidates.push((geometry.width - radius - from.x) / direction.x); }
    if (direction.x < -.000001) { candidates.push((radius - from.x) / direction.x); }
    if (direction.y > .000001) { candidates.push((geometry.height - radius - from.y) / direction.y); }
    if (direction.y < -.000001) { candidates.push((radius - from.y) / direction.y); }
    return Math.max(0, Math.min.apply(Math, candidates));
  }
  function first(from, direction, balls, geometry, limit, ignored) {
    var distance = wall(from, direction, geometry, limit), target = null, radius = geometry.radius * 2;
    balls.forEach(function (ball) {
      var dx, dy, along, across, hit;
      if (ball.out || ball.id === from.id || ignored.indexOf(ball.id) !== -1) { return; }
      dx = ball.x - from.x; dy = ball.y - from.y; along = dx * direction.x + dy * direction.y;
      across = dx * direction.y - dy * direction.x;
      if (along <= 0 || Math.abs(across) > radius) { return; }
      hit = along - Math.sqrt(Math.max(0, radius * radius - across * across));
      if (hit >= -.00001 && hit < distance) { distance = Math.max(0, hit); target = ball; }
    });
    return { point: at(from, direction, distance), distance: distance, target: target };
  }
  function trace(cue, aim, balls, geometry) {
    var direction, contact, normal, projection, remainder, tangent, objectRay, cueRay;
    if (!cue || cue.out || !aim) { return null; }
    direction = unit(aim.x - cue.x, aim.y - cue.y); if (!direction) { return null; }
    contact = first(cue, direction, balls, geometry, geometry.width + geometry.height, []);
    if (contact.target) {
      normal = unit(contact.target.x - contact.point.x, contact.target.y - contact.point.y);
      if (normal) {
        projection = direction.x * normal.x + direction.y * normal.y;
        objectRay = first(contact.target, normal, balls, geometry, .48 * Math.max(0, projection), ['cue']);
        remainder = Math.sqrt(Math.max(0, 1 - projection * projection));
        tangent = unit(direction.x - normal.x * projection, direction.y - normal.y * projection);
        if (tangent && remainder > .08) { cueRay = first({ id: 'cue', x: contact.point.x, y: contact.point.y }, tangent, balls, geometry, .28 * remainder, [contact.target.id]); }
      }
    }
    return { start: at(cue, direction, geometry.radius), contact: contact.point, target: contact.target, objectEnd: objectRay && objectRay.point, cueEnd: cueRay && cueRay.point };
  }
  window.HogPoolAimGeometry = { trace: trace };
}());
