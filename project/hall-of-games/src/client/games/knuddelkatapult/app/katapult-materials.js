// Gerenderte Materialoberflächen werden in echten Weltmaßen gekachelt, ohne Brett- oder Figurenduplikate.
(function () {
  var namespace = 'http://www.w3.org/2000/svg', installed = false;
  function node(name, attributes) {
    var element = document.createElementNS(namespace, name);
    Object.keys(attributes || {}).forEach(function (key) { element.setAttribute(key, attributes[key]); }); return element;
  }
  function install() {
    if (installed) { return; } installed = true;
    var svg = node('svg', { width: 0, height: 0, 'aria-hidden': 'true', 'class': 'material-definitions' }), defs = node('defs');
    [['wood',0,0], ['stone',-128,0], ['glass',0,-128], ['masonry',-128,-128]].forEach(function (item) {
      var pattern = node('pattern', { id: 'katapult-surface-' + item[0], width: 128, height: 128, patternUnits: 'userSpaceOnUse' });
      pattern.appendChild(node('image', { href: HogAssetUrl('assets/material-atlas-v2.png'), x: item[1], y: item[2], width: 256, height: 256 }));
      defs.appendChild(pattern);
    });
    svg.appendChild(defs); document.body.appendChild(svg);
  }
  function create(body) {
    install();
    var width = body.width, height = body.height, name = body.fixed ? 'masonry' : body.material;
    var svg = node('svg', { viewBox: '0 0 ' + width + ' ' + height, preserveAspectRatio: 'none', 'class': 'material-surface' });
    var face = node('g'), vertical = body.material === 'wood' && height > width;
    if (vertical) { face.setAttribute('transform', 'translate(' + width + ' 0) rotate(90)'); }
    face.appendChild(node('rect', { width: vertical ? height : width, height: vertical ? width : height, fill: 'url(#katapult-surface-' + name + ')', opacity: body.material === 'glass' ? 0.38 : 1 }));
    bevel(face, body.material, vertical ? height : width, vertical ? width : height);
    svg.appendChild(face);
    if (body.material === 'wood' && !body.fragment && Math.max(width, height) > 60) {
      [8, Math.max(width, height) - 8].forEach(function (at) {
        svg.appendChild(node('circle', { cx: vertical ? width / 2 : at, cy: vertical ? at : height / 2, r: 1.6, fill: '#6b4a28', stroke: '#ecd1a0', 'stroke-width': 0.6 }));
      });
    }
    return svg;
  }
  // Neunfach teilbare Rasterkanten behalten ihre Stärke auch an schmalen Balken.
  // Der Quellausschnitt entfernt nur den transparenten Renderabstand, keine Materialkante.
  function bevel(parent, material, width, height) {
    var crops = { wood: [50, 80, 1155, 1106], stone: [79, 100, 1100, 1071], glass: [55, 80, 1150, 1095] };
    var crop = crops[material];
    if (!crop) { return; }
    var edge = Math.min(material === 'stone' ? 6 : material === 'glass' ? 3.5 : 4.5, width / 3, height / 3);
    var sx = [crop[0], crop[0] + crop[2] * 0.15, crop[0] + crop[2] * 0.85, crop[0] + crop[2]];
    var sy = [crop[1], crop[1] + crop[3] * 0.15, crop[1] + crop[3] * 0.85, crop[1] + crop[3]];
    var dx = [0, edge, width - edge, width], dy = [0, edge, height - edge, height];
    for (var row = 0; row < 3; row += 1) {
      for (var column = 0; column < 3; column += 1) {
        if (row === 1 && column === 1) { continue; }
        var patch = node('svg', { x: dx[column], y: dy[row], width: dx[column + 1] - dx[column], height: dy[row + 1] - dy[row], viewBox: sx[column] + ' ' + sy[row] + ' ' + (sx[column + 1] - sx[column]) + ' ' + (sy[row + 1] - sy[row]), preserveAspectRatio: 'none', overflow: 'hidden' });
        patch.appendChild(node('image', { href: HogAssetUrl('assets/block-' + material + '-v3.png'), width: 1254, height: 1254 }));
        parent.appendChild(patch);
      }
    }
  }
  window.HogKatapultMaterials = { create: create };
}());
