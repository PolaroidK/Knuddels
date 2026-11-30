// Gemeinsame Weltkoordinaten und starre Körper; Darstellung und Kollision benutzen dieselben Maße.
(function (root) {
  var DT = 1 / 180;
  var materials = {
    wood: { density: 0.0018, health: 2.2, threshold: 160, friction: 0.58 },
    glass: { density: 0.0012, health: 0.85, threshold: 105, friction: 0.48 },
    stone: { density: 0.003, health: 6, threshold: 300, friction: 0.7 },
    target: { density: 0.001, health: 0.6, threshold: 72, friction: 0.6 },
    bird: { density: 0.004, health: Infinity, threshold: Infinity, friction: 0.6 }
  };
  function body(options) {
    var material = materials[options.material] || materials.stone;
    var area = options.radius ? Math.PI * options.radius * options.radius : options.width * options.height;
    var mass = area * material.density;
    var inertia = options.radius ? mass * options.radius * options.radius / 2 : mass * (options.width * options.width + options.height * options.height) / 12;
    return Object.assign({ angle: 0, vx: 0, vy: 0, omega: 0, removed: false, health: material.health,
      initialHealth: material.health, friction: material.friction, threshold: material.threshold,
      invMass: options.fixed ? 0 : 1 / mass, invInertia: options.fixed ? 0 : 1 / inertia
    }, options);
  }
  function vertices(b) {
    var c = Math.cos(b.angle), s = Math.sin(b.angle);
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(function (p) {
      var x = p[0] * b.width / 2, y = p[1] * b.height / 2;
      return { x: b.x + x * c - y * s, y: b.y + x * s + y * c };
    });
  }
  function advance(b) {
    b.vy += 900 * DT;
    b.vx *= 0.9998; b.vy *= 0.9998; b.omega *= 0.997;
    b.x += b.vx * DT; b.y += b.vy * DT; b.angle += b.omega * DT;
  }
  root.HogKatapultBodies = { create: body, vertices: vertices, advance: advance, materials: materials,
    width: 1200, height: 600, ground: 480, sling: { x: 185, y: 385 }, launchSpeed: 8.5, dt: DT };
}(typeof window === 'undefined' ? HOG.game : window));
