// Gemeinsame Geometrie-/Materialprojektion für Spielfeld und echte Levelvorschauen.
(function () {
  function figure(colour) { return HogAssetUrl('../../assets/figures/full/knuddel-' + colour + '.png'); }
  function create(body) {
    var node = document.createElement('div');
    node.className = 'physics-body material-' + body.material + (body.fragment ? ' fragment' : '') + (body.fixed ? ' is-anchored' : '');
    node.style.width = (body.radius ? body.radius * 2 : body.width) + 'px';
    node.style.height = (body.radius ? body.radius * 2 : body.height) + 'px';
    if (!body.radius) { node.appendChild(HogKatapultMaterials.create(body)); }
    if (body.colour) {
      var img = document.createElement('img'); img.src = figure(body.colour); img.alt = ''; img.draggable = false; node.appendChild(img);
    }
    if (body.material === 'target') {
      var glass = document.createElement('img'); glass.className = 'bubble-skin'; glass.src = HogAssetUrl('assets/glass-bubble-v2.png'); glass.alt = ''; glass.draggable = false; node.appendChild(glass);
    }
    return node;
  }
  function update(node, body, time) {
    var width = body.radius ? body.radius * 2 : body.width, height = body.radius ? body.radius * 2 : body.height;
    var angle = body.angle;
    if (body.material === 'bird' && Math.hypot(body.vx, body.vy) > 160) { angle += Math.atan2(body.vy, body.vx) * 0.5; }
    node.style.transform = 'translate(' + (body.x - width / 2).toFixed(2) + 'px,' + (body.y - height / 2).toFixed(2) + 'px) rotate(' + angle.toFixed(4) + 'rad)';
    node.classList.toggle('damaged', body.health < body.initialHealth * 0.7);
    if (body.fragment) { node.style.opacity = Math.min(0.8, Math.max(0, 3 - (time - body.born))); }
  }
  window.HogKatapultBodyView = { figure: figure, create: create, update: update };
}());
