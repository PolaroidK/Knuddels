// Rendert das nahtlose SVG-Brett, Pfadspuren und die Bewegung entlang der Wege.
(function () {
  var portNames = ['oben links', 'oben rechts', 'rechts oben', 'rechts unten', 'unten rechts', 'unten links', 'links unten', 'links oben'];
  function element(name, className) { var node = document.createElement(name); node.className = className || ''; return node; }
  function figure(colour, nick) { var image = element('img', 'path-pawn colour-' + colour); image.src = window.HogAssetUrl ? HogAssetUrl('../../assets/figures/full/knuddel-' + colour + '.png') : '../../assets/figures/full/knuddel-' + colour + '.png'; image.alt = nick; return image; }
  function positionPawn(pawn) { pawn.style.left = '50%'; pawn.style.top = '50%'; }
  function tile(data, selectedEntry, trail, focusColour) { var node = element('div', 'path-tile'); node.dataset.template = data.template || ''; node.appendChild(HogPathsRoutes.create(data, selectedEntry, trail, focusColour)); return node; }
  function fieldAt(root, position) { return root.querySelector('[data-position="' + position + '"]'); }
  function trailMap(state) { var values = {}; (state.trails || []).forEach(function (trail) { (trail.trace || []).forEach(function (step) { values[step.x + ':' + step.y] = { entry: step.entry, exit: step.exit, colour: (state.players.filter(function (player) { return player.id === trail.player; })[0] || {}).colour }; }); }); return values; }
  function render(root, state, actions) {
    var fields = {}, trails = trailMap(state), x, y, field, tileData;
    actions = actions || {}; root.textContent = ''; (state.board || []).forEach(function (entry) { fields[entry.x + ':' + entry.y] = entry; });
    for (y = 0; y < 6; y += 1) { for (x = 0; x < 6; x += 1) {
      field = element('div', 'path-field'); field.dataset.position = x + ':' + y; field.style.gridColumn = x + 1; field.style.gridRow = y + 1; tileData = fields[x + ':' + y];
      if (tileData) { field.appendChild(tile(tileData, null, trails[field.dataset.position])); }
      if (actions.canPlace && field.dataset.position === actions.target && !tileData) {
        field.classList.add('drop-target');
        field.ondragover = function (event) { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; };
        field.ondrop = function (event) { event.preventDefault(); if (actions.onDrop) { actions.onDrop(this.dataset.position, event.dataTransfer.getData('text/plain')); } };
      }
      root.appendChild(field);
    } }
    (state.players || []).filter(function (player) { return player.alive && player.id !== actions.skipPawn; }).forEach(function (player) {
      var pawn = figure(player.colour, player.nick), cell = fieldAt(root, player.x + ':' + player.y);
      if (cell) { positionPawn(pawn, player.entry); cell.appendChild(pawn); }
    });
  }
  function showPreview(root, position, tileData, rotation, entry, colour) { var field = fieldAt(root, position), preview; if (!field) { return; } preview = field.querySelector('.pending-tile'); if (preview) { preview.remove(); } if (!tileData) { return; } preview = tile({ template: tileData.template, connections: tileData.connections, rotation: rotation }, entry, null, colour); preview.classList.add('pending-tile'); field.insertBefore(preview, field.firstChild); }
  function preview(tileData, rotation, entry, colour) { return tile({ template: tileData.template, connections: tileData.connections, rotation: rotation }, entry, null, colour); }
  function describe(tileData, rotation, entry) { var selectedRoute = HogPathsRoutes.route({ connections: tileData.connections, rotation: rotation }, entry); return { label: 'Wegkachel ' + String(tileData.template || '').slice(-2), detail: selectedRoute ? 'Dein Weg: ' + portNames[selectedRoute.entry] + ' → ' + portNames[selectedRoute.exit] + '.' : 'Wähle eine Kachel, um deinen Weg zu sehen.' }; }
  function pointOnBoard(path, distance, root) { var point = path.getPointAtLength(distance), rect = path.ownerSVGElement.getBoundingClientRect(), board = root.getBoundingClientRect(); return { x: rect.left - board.left + point.x * rect.width / 100, y: rect.top - board.top + point.y * rect.height / 100 }; }
  function moveAlong(pawn, path, root, duration) { return new Promise(function (resolve) { var length = path.getTotalLength(), started = null; function frame(now) { var progress, position; if (started === null) { started = now; } progress = Math.min(1, (now - started) / duration); position = pointOnBoard(path, length * progress, root); pawn.style.left = position.x + 'px'; pawn.style.top = position.y + 'px'; if (progress < 1) { requestAnimationFrame(frame); } else { resolve(); } } requestAnimationFrame(frame); }); }
  function leaveBoard(pawn, path, exit, root) { return new Promise(function (resolve) { var start = pointOnBoard(path, path.getTotalLength(), root), rect = path.ownerSVGElement.getBoundingClientRect(), direction = exit < 2 ? [0, -1] : exit < 4 ? [1, 0] : exit < 6 ? [0, 1] : [-1, 0], end = { x: start.x + direction[0] * rect.width * 0.7, y: start.y + direction[1] * rect.height * 0.7 }, started = null; function frame(now) { var progress, x, y; if (started === null) { started = now; } progress = Math.min(1, (now - started) / 190); x = start.x + (end.x - start.x) * progress; y = start.y + (end.y - start.y) * progress; pawn.style.left = x + 'px'; pawn.style.top = y + 'px'; if (progress < 1) { requestAnimationFrame(frame); } else { pawn.remove(); resolve(); } } requestAnimationFrame(frame); }); }
  function animateMove(root, move, player) { var pawn, index = 0, trace = move && move.trace || []; if (!trace.length || !player) { return Promise.resolve(); } pawn = figure(player.colour, player.nick); pawn.classList.add('moving'); root.appendChild(pawn); function next() { var step = trace[index], field = fieldAt(root, step.x + ':' + step.y), path = field && HogPathsRoutes.routePath(field, step.entry); if (!path) { pawn.remove(); return Promise.resolve(); } return moveAlong(pawn, path, root, 500).then(function () { index += 1; if (index < trace.length) { return next(); } return move.leftBoard ? leaveBoard(pawn, path, step.exit, root) : undefined; }); } return next(); }
  window.HogPathsBoard = { render: render, showPreview: showPreview, preview: preview, describe: describe, animateMove: animateMove };
}());
