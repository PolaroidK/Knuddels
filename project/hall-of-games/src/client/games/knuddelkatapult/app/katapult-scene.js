// DOM-Renderer und Kamera; alle Positionen stammen unverändert aus der Physikwelt.
(function () {
  function create() {
    var camera = document.getElementById('camera'), world = document.getElementById('world');
    var space = document.getElementById('world-space'), layer = document.getElementById('bodies');
    var effects = document.getElementById('effects'), aim = document.getElementById('aim-bird');
    var flight = HogKatapultFlight.create(effects, space), time = 0;
    var nodes = {}, scale = 1, hitSize = 84, dots = [], previewKey = null, previewWorld, B = HogKatapultBodies;
    function figure(colour) { return HogKatapultBodyView.figure(colour); }
    function image(parent, colour) { var img = document.createElement('img'); img.src = figure(colour); img.alt = ''; img.draggable = false; parent.appendChild(img); return img; }
    function resize() {
      if (!camera.clientWidth || !camera.clientHeight) { return; }
      scale = Math.min(camera.clientWidth / B.width, camera.clientHeight / B.height);
      world.style.transform = 'scale(' + scale + ')';
      space.style.width = B.width * scale + 'px'; space.style.height = B.height * scale + 'px';
      hitSize = Math.max(84, 44 / scale); aim.style.width = hitSize + 'px'; aim.style.height = hitSize + 'px';
    }
    for (var i = 0; i < 48; i += 1) {
      var dot = document.createElement('span'); dot.className = 'trajectory-dot'; document.getElementById('trajectory').appendChild(dot); dots.push(dot);
    }
    function preview(angle, power, colour, pull, visible, obstacles, showPath) {
      var radians = angle * Math.PI / 180, dx = Math.cos(radians), dy = Math.sin(radians);
      var x = B.sling.x - dx * power * 0.88 * pull, y = B.sling.y + dy * power * 0.88 * pull;
      aim.hidden = !visible; document.getElementById('trajectory').hidden = !visible || !showPath || power < 15;
      aim.style.left = x - hitSize / 2 + 'px'; aim.style.top = y - hitSize / 2 + 'px';
      var src = figure(colour), img = aim.querySelector('img'); if (img.getAttribute('src') !== src) { img.src = src; }
      [[139, 340, 'band-left'], [231, 340, 'band-right']].forEach(function (p) {
        var band = document.getElementById(p[2]), bx = x - p[0], by = y - p[1];
        band.style.left = p[0] + 'px'; band.style.top = p[1] + 'px';
        band.style.width = Math.hypot(bx, by) + 'px'; band.style.transform = 'rotate(' + Math.atan2(by, bx) + 'rad)';
      });
      if (!visible || !showPath || power < 15) { previewKey = null; return; }
      var key = angle.toFixed(4) + ':' + power.toFixed(4);
      if (key === previewKey && previewWorld === obstacles) { return; }
      previewKey = key; previewWorld = obstacles;
      var path = HogKatapultTrajectory.trace(angle, power, obstacles);
      dots.forEach(function (dot, index) {
        dot.hidden = index >= path.length;
        if (dot.hidden) { return; }
        dot.style.left = path[index].x + 'px'; dot.style.top = path[index].y + 'px';
        dot.style.opacity = 1 - index / 75;
      });
    }
    function render(game) {
      time = game.world.time; flight.update(game);
      game.world.bodies.forEach(function (b) {
        if (b.id === 'ground') { return; }
        var node = nodes[b.id];
        if (b.removed) { if (node) { node.remove(); delete nodes[b.id]; } return; }
        if (!node) { node = HogKatapultBodyView.create(b); layer.appendChild(node); nodes[b.id] = node; }
        HogKatapultBodyView.update(node, b, game.world.time);
      });
    }
    function effect(event) {
      flight.impact(event, time);
      if (event.type === 'break' && event.material === 'glass') { HogKatapultGlassShatter.render(effects, event); return; }
      if (event.glass) { HogKatapultGlassShatter.render(effects, event.glass); }
      var node = document.createElement('div'); node.className = event.type === 'rescue' ? 'rescue-effect' : 'impact-spark';
      node.style.left = event.x + 'px'; node.style.top = event.y + 'px';
      if (event.type === 'rescue') { image(node, event.colour); }
      node.addEventListener('animationend', function () { node.remove(); }); effects.appendChild(node);
    }
    new ResizeObserver(resize).observe(camera); resize();
    return { render: render, preview: preview, effect: effect, figure: figure,
      clear: function () { layer.textContent = ''; Array.prototype.forEach.call(effects.children, function (node) { if (!node.classList.contains('flight-trail')) { node.remove(); } }); flight.clear(); nodes = {}; },
      coordinates: function (event) { return HogKatapultView.point(world, event, B); }
    };
  }
  window.HogKatapultScene = { create: create };
}());
