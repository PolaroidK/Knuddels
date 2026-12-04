// Bewahrt die kalibrierte Sterngeometrie und zeichnet benannte Figuren und Zielmulden.
(function () {
  var points = {}, colours = { red: 'Roter', yellow: 'Gelber', green: 'Grüner', blue: 'Blauer', purple: 'Violetter', turquoise: 'Türkiser' };
  function add(q, r, camp) { points[q + ':' + r] = { camp: camp }; }
  function rotate(q, r, turns) { var next, count; for (count = 0; count < turns; count += 1) { next = [-r, q + r]; q = next[0]; r = next[1]; } return [q, r]; }
  function build() {
    var q, r, row, column, point, camp;
    for (r = -4; r <= 4; r += 1) { for (q = Math.max(-4, -r - 4); q <= Math.min(4, -r + 4); q += 1) { add(q, r); } }
    for (camp = 0; camp < 6; camp += 1) { for (row = 0; row < 4; row += 1) { for (column = 0; column <= row; column += 1) { point = rotate(4 - row + column, -8 + row, camp); add(point[0], point[1], camp); } } }
  }
  function position(id) { var well = window.HogHalmaWells[id]; if (!well) { throw new Error('Unkalibrierte Halma-Mulde: ' + id); } return { x: well[0], y: well[1] }; }
  function setPosition(element, id) { var place = position(id); element.style.left = place.x + '%'; element.style.top = place.y + '%'; }
  function node(name, className) { var element = document.createElement(name); element.className = className || ''; return element; }
  function picture(colour) { var path = '../../assets/figures/full/knuddel-' + colour + '.png'; return window.HogAssetUrl ? HogAssetUrl(path) : path; }
  function routeFor(state, token) { return (state.legal || []).filter(function (entry) { return entry.token === token; })[0] || null; }
  function render(root, state, selected, actions) {
    var selectable = {}, selectedRoute = routeFor(state, selected), destinations = {}, cells = Object.keys(points).sort();
    var focused = document.activeElement && document.activeElement.dataset, restoreToken = focused && focused.token, restoreCell = focused && focused.cell;
    var enabled = state.phase === 'active' && state.turn === 'you' && !actions.locked;
    root.textContent = ''; root.setAttribute('aria-busy', actions.locked ? 'true' : 'false');
    (state.legal || []).forEach(function (entry) { selectable[entry.token] = true; });
    if (selectedRoute) { selectedRoute.routes.forEach(function (route) { destinations[route.to] = true; }); }
    cells.forEach(function (id, index) {
      if (!destinations[id]) { return; }
      var cell = node('button', 'halma-hole legal-destination'); cell.type = 'button'; cell.disabled = !enabled;
      cell.setAttribute('aria-label', 'Zielmulde ' + (index + 1) + ' für den ausgewählten Knuddel');
      cell.dataset.cell = id; setPosition(cell, id); cell.onclick = function () { if (enabled) { actions.move(selected, id); } }; root.appendChild(cell);
    });
    state.pieces.forEach(function (piece, index) {
      var canSelect = !!selectable[piece.id], isSelected = selected === piece.id;
      var token = node(canSelect ? 'button' : 'span', 'halma-token colour-' + piece.colour + (canSelect && !selected ? ' selectable' : '') + (isSelected ? ' selected' : ''));
      var image = node('img'), label = colours[piece.colour] + ' Knuddel ' + (index % 10 + 1) + ', Mulde ' + (cells.indexOf(piece.position) + 1);
      image.src = picture(piece.colour); image.alt = ''; image.draggable = false; token.appendChild(image);
      token.setAttribute('aria-label', label); token.dataset.token = piece.id; setPosition(token, piece.position);
      if (canSelect) {
        token.type = 'button'; token.disabled = !enabled; token.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
        token.onclick = function () { if (enabled) { actions.select(piece.id); } };
      } else { token.setAttribute('role', 'img'); }
      root.appendChild(token);
    });
    Array.prototype.forEach.call(root.querySelectorAll('button'), function (button) {
      if (!button.disabled && (restoreToken && button.dataset.token === restoreToken || restoreCell && button.dataset.cell === restoreCell)) { button.focus({ preventScroll: true }); }
    });
  }
  function animate(root, state, event, done) {
    var piece = state.pieces.filter(function (entry) { return entry.id === event.token; })[0], target, mover, path, index = 0, elapsed = 0, from;
    if (!piece || event.type !== 'move') { done(); return; }
    target = Array.prototype.filter.call(root.querySelectorAll('[data-token]'), function (token) { return token.dataset.token === event.token; })[0];
    if (target) { target.classList.add('animation-target'); }
    mover = node('span', 'halma-token moving-token'); var image = node('img'); image.src = picture(piece.colour); image.alt = ''; mover.appendChild(image);
    mover.setAttribute('aria-hidden', 'true'); setPosition(mover, event.from); root.appendChild(mover); path = event.path || [event.to]; from = position(event.from);
    var loop = HogRuntimeActivity.animation(function (now, delta) {
      var to = position(path[index]), progress; elapsed += delta; progress = Math.min(1, elapsed / 280);
      mover.style.left = from.x + (to.x - from.x) * progress + '%'; mover.style.top = from.y + (to.y - from.y) * progress + '%';
      mover.style.transform = 'translateY(' + (-Math.sin(progress * Math.PI) * 14) + 'px) scale(' + (1 + Math.sin(progress * Math.PI) * .1) + ')';
      if (progress < 1) { return true; }
      index += 1; elapsed = 0; from = to;
      if (index < path.length) { return true; }
      mover.remove(); if (target) { target.classList.remove('animation-target'); } done(); return false;
    });
    loop.start();
  }
  build(); window.HogHalmaBoard = { render: render, animate: animate, picture: picture };
}());
