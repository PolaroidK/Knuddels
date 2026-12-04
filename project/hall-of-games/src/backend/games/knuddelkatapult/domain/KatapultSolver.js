// Feste Zeitschritte, Impulsübertragung, Drehmoment und Coulomb-Reibung ohne Renderer-Abhängigkeit.
(function (root) {
  var DT = root.HogKatapultBodies.dt;
  function velocity(b, p) { return { x: b.vx - b.omega * (p.y - b.y), y: b.vy + b.omega * (p.x - b.x) }; }
  function relative(a, b, p, n) {
    var one = velocity(a, p), two = velocity(b, p);
    return (two.x - one.x) * n.x + (two.y - one.y) * n.y;
  }
  function effective(a, b, p, n) {
    var ra = (p.x - a.x) * n.y - (p.y - a.y) * n.x;
    var rb = (p.x - b.x) * n.y - (p.y - b.y) * n.x;
    return a.invMass + b.invMass + ra * ra * a.invInertia + rb * rb * b.invInertia;
  }
  function impulse(a, b, p, n, value) {
    a.vx -= n.x * value * a.invMass; a.vy -= n.y * value * a.invMass;
    a.omega -= ((p.x - a.x) * n.y - (p.y - a.y) * n.x) * value * a.invInertia;
    b.vx += n.x * value * b.invMass; b.vy += n.y * value * b.invMass;
    b.omega += ((p.x - b.x) * n.y - (p.y - b.y) * n.x) * value * b.invInertia;
  }
  function prepare(c) {
    c.points = c.points.map(function (p) {
      var speed = relative(c.a, c.b, p, c.normal);
      return { x: p.x, y: p.y, normalImpulse: 0, tangentImpulse: 0, bounce: speed < -80 ? -speed * 0.12 : 0 };
    });
    c.impact = Math.max.apply(null, c.points.map(function (p) { return -relative(c.a, c.b, p, c.normal); }));
    return c;
  }
  function solve(c) {
    var a = c.a, b = c.b, n = c.normal, t = { x: -n.y, y: n.x };
    c.points.forEach(function (p) {
      var old = p.normalImpulse;
      p.normalImpulse = Math.max(0, old + (p.bounce - relative(a, b, p, n)) / effective(a, b, p, n));
      impulse(a, b, p, n, p.normalImpulse - old);
      var limit = Math.sqrt(a.friction * b.friction) * p.normalImpulse;
      old = p.tangentImpulse;
      p.tangentImpulse = Math.max(-limit, Math.min(limit, old - relative(a, b, p, t) / effective(a, b, p, t)));
      impulse(a, b, p, t, p.tangentImpulse - old);
    });
  }
  function step(world, onImpact) {
    if (world.sleeping) { world.time += DT; return; }
    var active = world.bodies.filter(function (b) { return !b.removed; }), contacts = [];
    world.time += DT;
    active.forEach(function (b) {
      if (!b.invMass) { return; }
      root.HogKatapultBodies.advance(b);
      if (b.y > 760 || b.x < -160 || b.x > 1480) { b.removed = true; if (onImpact) { onImpact(b, null, 1000); } }
    });
    for (var i = 0; i < active.length; i += 1) {
      for (var j = i + 1; j < active.length; j += 1) {
        var a = active[i], b = active[j];
        if ((!a.invMass && !b.invMass) || a.removed || b.removed) { continue; }
        if (Math.abs(a.x - b.x) > (a.radius || (a.width + a.height) / 2) + (b.radius || (b.width + b.height) / 2)) { continue; }
        var contact = root.HogKatapultContacts.between(a, b);
        if (contact) { contacts.push(prepare(contact)); }
      }
    }
    for (var pass = 0; pass < 14; pass += 1) { contacts.forEach(solve); }
    contacts.forEach(function (c) {
      var correction = Math.max(0, c.depth - 0.12) * 0.65 / (c.a.invMass + c.b.invMass);
      c.a.x -= c.normal.x * correction * c.a.invMass; c.a.y -= c.normal.y * correction * c.a.invMass;
      c.b.x += c.normal.x * correction * c.b.invMass; c.b.y += c.normal.y * correction * c.b.invMass;
      if (onImpact && c.impact > 55) { onImpact(c.a, c.b, c.impact); }
    });
    active.forEach(function (b) { if (b.fragment && world.time - b.born > 3) { b.removed = true; } });
    // Eine ruhende Kontaktinsel schläft ein und wird beim nächsten Wurf gemeinsam geweckt.
    var moving = active.some(function (b) { return b.invMass && !b.removed && (Math.hypot(b.vx, b.vy) > 4 || Math.abs(b.omega) > 0.15); });
    world.quiet = moving ? 0 : (world.quiet || 0) + DT;
    if (world.quiet > 0.6) {
      world.sleeping = true;
      active.forEach(function (b) { b.vx = 0; b.vy = 0; b.omega = 0; });
    }
  }
  root.HogKatapultSolver = { step: step };
}(typeof window === 'undefined' ? HOG.game : window));
