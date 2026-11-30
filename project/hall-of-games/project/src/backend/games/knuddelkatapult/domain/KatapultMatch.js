// Lokales Übungslevel ohne Ranglisten-/Gewinnauszahlung. Physik ist die einzige Ergebnisquelle.
(function (root) {
  function create(levelId) {
    var world = root.HogKatapultLevel.create(levelId), B = root.HogKatapultBodies;
    var game = { world: world, level: world.level, phase: 'aim', ticks: 0, used: 0, rescued: 0, score: 0, events: [], result: null };
    var lastImpact = {}, shotTime = 0, quiet = 0, fragmentId = 0, pendingResign = false;
    function release(b) {
      if (b.material === 'target' && !b.rescued) {
        b.rescued = true; game.rescued += 1; game.score += 1000;
        game.events.push({ type: 'rescue', id: b.id, x: b.x, y: b.y, colour: b.colour,
          glass: { x: b.x, y: b.y, width: b.radius * 2, height: b.radius * 2, angle: b.angle, vx: b.vx, vy: b.vy, omega: b.omega } });
      }
    }
    function breakBody(b) {
      b.removed = true;
      if (b.material === 'target') { release(b); return; }
      if (b.fragment || b.material === 'bird') { return; }
      game.score += b.material === 'stone' ? 150 : 75;
      game.events.push({ type: 'break', id: b.id, x: b.x, y: b.y, material: b.material,
        width: b.width, height: b.height, angle: b.angle, vx: b.vx, vy: b.vy, omega: b.omega });
      // Zerborstenes Glas trägt nicht weiter. Feine Splitter werden als kurzlebige Partikel dargestellt.
      if (b.material === 'glass') { return; }
      for (var i = 0; i < 3; i += 1) {
        var offset = (i - 1) * b.width / 3, c = Math.cos(b.angle), s = Math.sin(b.angle);
        world.bodies.push(B.create({ id: 'fragment-' + fragmentId++, material: b.material,
          x: b.x + offset * c, y: b.y + offset * s, width: b.width / 3 - 0.5, height: b.height,
          vx: b.vx - b.omega * offset * s, vy: b.vy + b.omega * offset * c,
          angle: b.angle, omega: b.omega, fragment: true, born: world.time, health: Infinity }));
      }
    }
    function impact(a, b, speed) {
      if (game.phase !== 'flight') { return; }
      var key = [a.id, b ? b.id : 'outside'].sort().join(':'), previous = lastImpact[key];
      if (previous !== undefined && world.time - previous < 0.12) { return; }
      lastImpact[key] = world.time;
      [a, b].forEach(function (body) {
        if (!body || body.fixed || body.fragment || body.rescued) { return; }
        if (body.removed) { release(body); return; }
        if (speed > body.threshold) {
          body.health -= (speed - body.threshold) * 0.018;
          if (body.health <= 0) { breakBody(body); }
        }
      });
    }
    function finish(result) {
      game.phase = 'finished'; game.result = result;
      if (result === 'won') { game.score += (game.level.throws - game.used) * 500; }
      game.events.push({ type: 'finish', result: result });
    }
    game.launch = function (angle, power) {
      if (game.phase !== 'aim' || game.used >= game.level.throws || !Number.isFinite(angle) || !Number.isFinite(power) || angle < 5 || angle > 70 || power < 15 || power > 100) { return false; }
      var radians = angle * Math.PI / 180, speed = power * B.launchSpeed;
      world.sleeping = false; world.quiet = 0;
      world.bodies.push(B.create({ id: 'shot-' + game.used, material: 'bird', colour: root.HogKatapultLevel.colours[game.used],
        x: B.sling.x, y: B.sling.y, radius: 21, vx: Math.cos(radians) * speed, vy: -Math.sin(radians) * speed }));
      game.used += 1; game.phase = 'flight'; shotTime = world.time; quiet = 0; lastImpact = {};
      return true;
    };
    game.step = function () {
      if (game.phase === 'finished') { return; }
      game.ticks += 1;
      root.HogKatapultSolver.step(world, impact);
      if (game.phase !== 'flight') { return; }
      var moving = world.bodies.some(function (b) { return b.invMass && !b.removed && (Math.hypot(b.vx, b.vy) > 14 || Math.abs(b.omega) > 0.3); });
      quiet = moving ? 0 : quiet + B.dt;
      if (world.time - shotTime < 1 || quiet < 0.65) { return; }
      if (pendingResign) { finish('resigned'); }
      else if (game.rescued === game.level.targets) { finish('won'); }
      else if (game.used === game.level.throws) { finish('lost'); }
      else { game.phase = 'aim'; }
    };
    game.resign = function () {
      if (game.phase === 'finished') { return; }
      if (game.phase === 'flight') { pendingResign = true; } else { finish('resigned'); }
    };
    game.consumeEvents = function () { var events = game.events; game.events = []; return events; };
    return game;
  }
  root.HogKatapultMatch = { create: create };
}(typeof window === 'undefined' ? HOG.game : window));
