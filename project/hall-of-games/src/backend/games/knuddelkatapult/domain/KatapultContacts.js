// Konvexe Kontaktgeometrie: Kreise und frei rotierende Rechtecke mit zwei Auflagepunkten.
(function (root) {
  var bodies = root.HogKatapultBodies;
  function dot(a, b) { return a.x * b.x + a.y * b.y; }
  function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }
  function circleCircle(a, b) {
    var x = b.x - a.x, y = b.y - a.y, distance = Math.hypot(x, y), radius = a.radius + b.radius;
    if (distance >= radius) { return null; }
    var n = distance ? { x: x / distance, y: y / distance } : { x: 1, y: 0 };
    return { normal: n, depth: radius - distance, points: [{ x: a.x + n.x * (a.radius - (radius - distance) / 2), y: a.y + n.y * (a.radius - (radius - distance) / 2) }] };
  }
  function boxCircle(a, b) {
    var c = Math.cos(a.angle), s = Math.sin(a.angle), dx = b.x - a.x, dy = b.y - a.y;
    var x = dx * c + dy * s, y = -dx * s + dy * c;
    var px = clamp(x, -a.width / 2, a.width / 2), py = clamp(y, -a.height / 2, a.height / 2);
    var nx = x - px, ny = y - py, distance = Math.hypot(nx, ny), depth = b.radius - distance;
    if (depth <= 0) { return null; }
    if (distance < 0.00001) {
      var edgeX = a.width / 2 - Math.abs(x), edgeY = a.height / 2 - Math.abs(y);
      nx = edgeX < edgeY ? (x >= 0 ? 1 : -1) : 0;
      ny = edgeX < edgeY ? 0 : (y >= 0 ? 1 : -1);
      depth = b.radius + Math.min(edgeX, edgeY);
      px = x + nx * Math.min(edgeX, edgeY); py = y + ny * Math.min(edgeX, edgeY);
    } else { nx /= distance; ny /= distance; }
    return { normal: { x: nx * c - ny * s, y: nx * s + ny * c }, depth: depth,
      points: [{ x: a.x + px * c - py * s, y: a.y + px * s + py * c }] };
  }
  function clip(poly, origin, normal, extent) {
    var result = [];
    poly.forEach(function (one, i) {
      var two = poly[(i + 1) % poly.length];
      var d1 = (one.x - origin.x) * normal.x + (one.y - origin.y) * normal.y - extent;
      var d2 = (two.x - origin.x) * normal.x + (two.y - origin.y) * normal.y - extent;
      if (d1 <= 0.001) { result.push(one); }
      if ((d1 < 0) !== (d2 < 0)) {
        var t = d1 / (d1 - d2);
        result.push({ x: one.x + (two.x - one.x) * t, y: one.y + (two.y - one.y) * t });
      }
    });
    return result;
  }
  function boxBox(a, b) {
    var va = bodies.vertices(a), vb = bodies.vertices(b), depth = Infinity, normal;
    var axes = [a.angle, a.angle + Math.PI / 2, b.angle, b.angle + Math.PI / 2];
    for (var i = 0; i < axes.length; i += 1) {
      var n = { x: Math.cos(axes[i]), y: Math.sin(axes[i]) };
      var pa = va.map(function (p) { return dot(p, n); }), pb = vb.map(function (p) { return dot(p, n); });
      var overlap = Math.min(Math.max.apply(null, pa), Math.max.apply(null, pb)) - Math.max(Math.min.apply(null, pa), Math.min.apply(null, pb));
      if (overlap <= 0) { return null; }
      if (overlap < depth) { depth = overlap; normal = n; }
    }
    if ((b.x - a.x) * normal.x + (b.y - a.y) * normal.y < 0) { normal = { x: -normal.x, y: -normal.y }; }
    var polygon = va;
    [0, 1, 2, 3].forEach(function (side) {
      var angle = b.angle + side * Math.PI / 2;
      polygon = clip(polygon, b, { x: Math.cos(angle), y: Math.sin(angle) }, side % 2 ? b.height / 2 : b.width / 2);
    });
    if (!polygon.length) { return null; }
    var tangent = { x: -normal.y, y: normal.x };
    polygon.sort(function (one, two) { return dot(one, tangent) - dot(two, tangent); });
    var points = [polygon[0]], end = polygon[polygon.length - 1];
    if (Math.hypot(end.x - points[0].x, end.y - points[0].y) > 1) { points.push(end); }
    return { normal: normal, depth: depth, points: points };
  }
  function contact(a, b) {
    var result;
    if (a.radius && b.radius) { result = circleCircle(a, b); }
    else if (!a.radius && !b.radius) { result = boxBox(a, b); }
    else if (b.radius) { result = boxCircle(a, b); }
    else { result = boxCircle(b, a); if (result) { result.normal.x *= -1; result.normal.y *= -1; } }
    if (result) { result.a = a; result.b = b; }
    return result;
  }
  root.HogKatapultContacts = { between: contact };
}(typeof window === 'undefined' ? HOG.game : window));
