// Zeitschrittbasierte Tischbewegung: gemeinsame Grenzen, Schwerkraft und Würfelkontakte.
(function (root) {
  function create(width, height, sizes, seed, options) {
    var opts = options || {};
    var random = root.HogDice3DMath.mulberry32(seed), bodies = sizes.map(function (size, index) {
      var radius = size * .82, columns = 3, rows = Math.ceil(sizes.length / columns);
      return { size: size, x: width * ((index % columns + .5) / columns), y: height * ((Math.floor(index / columns) + .5) / rows), z: size * (.2 + random() * .15), vx: (random() - .5) * 190, vy: (random() - .5) * 150, vz: 35 + random() * 40, radius: radius };
    }), accumulator = 0;
    function contact(body, kind, strength, other) { if (opts.onContact) { opts.onContact(body, kind, strength, other); } }
    function constrain(body) {
      var bounds = opts.bounds && opts.bounds(body, width, height);
      [['x', 'vx', width], ['y', 'vy', height]].forEach(function (axis) {
        var margin = Math.min(axis[0] === 'y' ? body.size * 1.25 : body.radius, axis[2] / 2);
        var lower = bounds ? bounds[axis[0] + 'Min'] : margin;
        var upper = bounds ? bounds[axis[0] + 'Max'] : axis[2] - (axis[0] === 'y' ? body.size * .65 : margin);
        if (body[axis[0]] < lower || body[axis[0]] > upper) {
          var incoming = !opts.bounds || (body[axis[0]] < lower ? body[axis[1]] < 0 : body[axis[1]] > 0);
          body[axis[0]] = Math.max(lower, Math.min(upper, body[axis[0]]));
          if (incoming) { contact(body, 'wall', Math.abs(body[axis[1]])); body[axis[1]] *= -.5; }
        }
      });
      if (opts.constrain) { opts.constrain(body); }
    }
    function step(dt) {
      bodies.forEach(function (body) {
        if (opts.active && !opts.active(body)) { return; }
        body.vz -= 1100 * dt; body.z += body.vz * dt;
        if (body.z < 0) { body.z = 0; if (Math.abs(body.vz) > 35) { contact(body, 'floor', Math.abs(body.vz)); } body.vz = Math.abs(body.vz) > 35 ? -body.vz * .33 : 0; }
        var drag = Math.exp(-(body.z > 0 ? 1.4 : 8) * dt);
        body.vx *= drag; body.vy *= drag; body.x += body.vx * dt; body.y += body.vy * dt;
        constrain(body);
      });
      bodies.forEach(function (a, index) { bodies.slice(index + 1).forEach(function (b) {
        if (opts.active && (!opts.active(a) || !opts.active(b))) { return; }
        var dx = b.x - a.x, dy = b.y - a.y, distance = Math.hypot(dx, dy), minimum = a.radius + b.radius;
        if (distance >= minimum || Math.abs(a.z - b.z) > minimum) { return; }
        var nx = distance ? dx / distance : 1, ny = distance ? dy / distance : 0, push = (minimum - distance) / 2, impact = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
        if (impact < 0) { a.vx += impact * .7 * nx; a.vy += impact * .7 * ny; b.vx -= impact * .7 * nx; b.vy -= impact * .7 * ny; contact(a, 'die', -impact, b); }
      }); });
      bodies.forEach(constrain);
      if (opts.onStep) { opts.onStep(dt); }
    }
    function advance(seconds) { accumulator += Math.max(0, Math.min(.1, seconds)); while (accumulator >= 1 / 120) { step(1 / 120); accumulator -= 1 / 120; } return bodies; }
    return { bodies: bodies, advance: advance, resize: function (nextWidth, nextHeight) { width = nextWidth; height = nextHeight; bodies.forEach(constrain); } };
  }
  function animate(physics, models, active, surface) {
    var lastTime, lastWidth, lastHeight;
    function frame(now) {
      if (!active() || !models.length) { return; }
      if (surface && (lastWidth !== surface.clientWidth || lastHeight !== surface.clientHeight)) { lastWidth = surface.clientWidth; lastHeight = surface.clientHeight; physics.resize(lastWidth, lastHeight); }
      physics.advance(lastTime === undefined ? 0 : (now - lastTime) / 1000); lastTime = now;
      models.forEach(function (entry, index) {
        var body = physics.bodies[index]; entry.model.element.style.position = 'absolute';
        entry.model.element.style.left = (body.x - entry.size * .59) + 'px'; entry.model.element.style.top = (body.y - entry.size * .86) + 'px';
      });
      root.requestAnimationFrame(frame);
    }
    root.requestAnimationFrame(frame);
  }
  function size(die, count) {
    var parent = die.parentNode, columns = Number(parent.getAttribute('data-hog-dice-columns')) || count, gap = parseFloat(root.getComputedStyle(parent).gap) || 6;
    return Math.max(28, Math.min(die.getBoundingClientRect().width, (parent.clientWidth - gap * (columns - 1)) / columns / 1.38));
  }
  function prepare(surface, seed) {
    return create(surface.clientWidth, surface.clientHeight, Array.prototype.map.call(surface.querySelectorAll('.die.rolling'), function (die) { return size(die, 3) * .8; }), seed);
  }
  root.HogDiceThrowPhysics = { create: create, animate: animate, prepare: prepare, size: size };
}(typeof window !== 'undefined' ? window : this));
