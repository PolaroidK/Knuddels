// Körperzustand, physikalische Zeit und Ergebnisbindung der Brettspielarena.
(function (root) {
  'use strict';
  var layout = root.HogDiceArenaLayout, orientation = root.HogDiceArenaOrientation;
  function create(width, height, specs, options) {
    var opts = options || {}, random = opts.random || function () { return layout.random(0, 1); }, elapsed = 0;
    var size = layout.fit(width, height, specs.length, layout.dieSize(width, height, specs.length, opts.size));
    var bodies, physics = root.HogDiceThrowPhysics.create(width, height, specs.map(function () { return size; }), random() * 4294967296, {
      bounds: layout.bounds, constrain: avoid, onContact: contact, onStep: rotate,
      active: function (body) { return elapsed >= body.delay; }
    });
    bodies = physics.bodies;
    function initialize(body, index) {
      var columns = Math.ceil(Math.sqrt(bodies.length)), rows = Math.ceil(bodies.length / columns), bounds;
      body.radius = size * .94; body.lift = size * .65; bounds = layout.bounds(body, width, height);
      body.x = bounds.xMin + (bounds.xMax - bounds.xMin) * ((index % columns + .5) / columns);
      body.y = bounds.yMin + (bounds.yMax - bounds.yMin) * ((Math.floor(index / columns) + .5) / rows);
      body.vx = (random() - .5) * 440; body.vy = (random() - .5) * 360;
      if (opts.from === 'top' || !opts.from) { body.y = bounds.yMin + Math.floor(index / columns) * size * 2; body.vy = 200 + random() * 160; }
      body.z = size * .15; body.vz = Math.sqrt(2 * 1100 * body.lift) * .75;
      body.angular = [12 + random() * 12, (random() - .5) * 32, (random() - .5) * 28];
      body.rotation = orientation.spin(root.HogDice3DMath.rx(0), body.angular, random());
      body.target = orientation.target(specs[index].value, (.5 + random() * .2));
      body.delay = random() * (opts.staggerMs || 0) / 1000; body.resting = false; body.settling = false;
      body.value = specs[index].value; body.colour = specs[index].colour;
    }
    function contact(body, kind, strength, other) {
      if (body.angular && strength > 5) {
        body.settling = false; body.resting = false;
        body.angular = body.angular.map(function (n) { return n * (kind === 'floor' ? .55 : .8); });
        if (kind !== 'floor') { body.angular[1] += strength / Math.max(20, body.size) * .12; }
      }
      if (other && other.angular) { other.resting = false; other.settling = false; other.angular[1] -= strength / Math.max(20, other.size) * .12; }
      if (opts.onContact && strength > 5) { opts.onContact(bodies.indexOf(body), kind, strength); }
    }
    function avoid(body) {
      (opts.avoid || []).forEach(function (box) {
        var left = box.x * width - body.radius, right = (box.x + box.w) * width + body.radius;
        var top = box.y * height - body.radius, bottom = (box.y + box.h) * height + body.radius;
        if (body.x <= left || body.x >= right || body.y <= top || body.y >= bottom) { return; }
        var edges = [{ axis: 'x', value: left }, { axis: 'x', value: right }, { axis: 'y', value: top }, { axis: 'y', value: bottom }];
        edges.sort(function (a, b) { return Math.abs(body[a.axis] - a.value) - Math.abs(body[b.axis] - b.value); });
        var edge = edges[0]; body[edge.axis] = edge.value; body['v' + edge.axis] *= -.5;
      });
    }
    function rotate(dt) {
      elapsed += dt;
      bodies.forEach(function (body) {
        if (elapsed < body.delay || body.resting) { return; }
        if (body.z === 0 && Math.hypot(body.vx, body.vy) < 18 && Math.hypot.apply(Math, body.angular) < 5) { body.settling = true; }
        if (body.settling) {
          var next = orientation.approach(body.rotation, body.target, dt * 8);
          body.rotation = next.rotation;
          if (next.done && Math.hypot(body.vx, body.vy) < 2) { body.resting = true; body.vx = 0; body.vy = 0; body.angular = [0, 0, 0]; }
        } else {
          body.rotation = orientation.spin(body.rotation, body.angular, dt);
          body.angular = body.angular.map(function (n) { return n * Math.exp(-(body.z > 0 ? .6 : 7) * dt); });
        }
      });
    }
    bodies.forEach(initialize);
    function advance(seconds) { physics.advance(seconds); return bodies; }
    function resize(nextWidth, nextHeight) {
      var nextSize = layout.fit(nextWidth, nextHeight, specs.length, layout.dieSize(nextWidth, nextHeight, specs.length, opts.size));
      bodies.forEach(function (body) {
        body.x *= nextWidth / width; body.y *= nextHeight / height; body.z *= nextSize / body.size; body.vz *= Math.sqrt(nextSize / body.size);
        body.size = nextSize; body.radius = nextSize * .94; body.lift = nextSize * .65;
      });
      width = nextWidth; height = nextHeight; physics.resize(width, height);
    }
    function rest() { bodies.forEach(function (body) { body.z = 0; body.vz = 0; body.vx = 0; body.vy = 0; body.rotation = body.target; body.angular = [0, 0, 0]; body.resting = true; }); }
    return { bodies: bodies, advance: advance, resize: resize, reduce: rest, resting: function () { return bodies.every(function (body) { return body.resting; }); } };
  }
  root.HogDiceArenaMotion = { create: create };
}(window));
