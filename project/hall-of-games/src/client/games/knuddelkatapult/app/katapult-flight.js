// Flugspur und Trefferreaktion folgen den echten Körperpositionen; die Spielregeln bleiben im Physikkern.
(function () {
  var namespace = 'http://www.w3.org/2000/svg';
  function svg(name, attributes) {
    var node = document.createElementNS(namespace, name);
    Object.keys(attributes).forEach(function (key) { node.setAttribute(key, attributes[key]); }); return node;
  }
  function create(layer, space) {
    var trail = svg('svg', { viewBox: '0 0 1200 600', 'class': 'flight-trail', 'aria-hidden': 'true' });
    var defs = svg('defs', {}), gradient = svg('linearGradient', { id: 'katapult-flight-colour', gradientUnits: 'userSpaceOnUse' });
    gradient.appendChild(svg('stop', { offset: 0, 'stop-color': '#d6efff', 'stop-opacity': 0 }));
    gradient.appendChild(svg('stop', { offset: 1, 'stop-color': '#f6edc9', 'stop-opacity': 0.8 }));
    defs.appendChild(gradient); trail.appendChild(defs);
    var glow = svg('path', { fill: 'none', stroke: 'url(#katapult-flight-colour)', 'stroke-width': 9, 'stroke-linecap': 'round', opacity: 0.2 });
    var core = svg('path', { fill: 'none', stroke: 'url(#katapult-flight-colour)', 'stroke-width': 3, 'stroke-linecap': 'round' });
    trail.appendChild(glow); trail.appendChild(core); layer.appendChild(trail);
    var samples = [], lastShot = '', lastTime = -1, lastImpact = -1, shake;
    function clear() { samples = []; lastShot = ''; lastTime = -1; lastImpact = -1; trail.style.display = 'none'; if (shake) { shake.cancel(); } }
    function update(game) {
      var shot = game.world.bodies.filter(function (body) { return body.id === 'shot-' + (game.used - 1); })[0];
      if (game.phase !== 'flight' || !shot || shot.removed || Math.hypot(shot.vx, shot.vy) < 160) { trail.style.display = 'none'; samples = []; return; }
      if (lastShot !== shot.id) { samples = []; lastShot = shot.id; }
      if (game.world.time !== lastTime) { samples.push({ x: shot.x, y: shot.y }); lastTime = game.world.time; }
      if (samples.length > 7) { samples.shift(); }
      var path = samples.map(function (point, index) { return (index ? 'L' : 'M') + point.x.toFixed(2) + ',' + point.y.toFixed(2); }).join(' ');
      glow.setAttribute('d', path); core.setAttribute('d', path);
      gradient.setAttribute('x1', samples[0].x); gradient.setAttribute('y1', samples[0].y);
      gradient.setAttribute('x2', shot.x); gradient.setAttribute('y2', shot.y); trail.style.display = '';
    }
    function impact(event, time) {
      if (time - lastImpact < 0.14) { return; }
      lastImpact = time;
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { return; }
      if (space.animate) {
        if (shake) { shake.cancel(); }
        shake = space.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(3px,1px)' }, { transform: 'translate(-2px,-1px)' }, { transform: 'translate(1px,0)' }, { transform: 'translate(0,0)' }], { duration: 150 });
      }
      if (event.type !== 'break' || event.material === 'glass') { return; }
      for (var i = 0; i < 7; i += 1) {
        var dust = document.createElement('span'); dust.className = 'impact-dust dust-' + event.material;
        dust.style.left = event.x + 'px'; dust.style.top = event.y + 'px';
        dust.style.setProperty('--dust-x', ((i - 3) * 12) + 'px'); dust.style.setProperty('--dust-y', (-12 - (i % 3) * 14) + 'px');
        dust.addEventListener('animationend', function () { this.remove(); }); layer.appendChild(dust);
      }
    }
    return { update: update, clear: clear, impact: impact };
  }
  window.HogKatapultFlight = { create: create, speed: 1.6, releaseSeconds: 0.065, maxSteps: 32 };
}());
