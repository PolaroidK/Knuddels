// Zeichnet Originalfiguren und erlaubte Aktionen auf dem unveränderten Brett.
(function () {
  var geometry = HogAergereGeometry;
  function node(name, className) { var item = document.createElement(name); item.className = className || ''; return item; }
  function asset(path) { return window.HogAssetUrl ? HogAssetUrl(path) : path; }
  function picture(colour) { return asset('../../assets/figures/full/knuddel-' + colour + '.png'); }
  function setPosition(element, position) { element.style.left = position.x + '%'; element.style.top = position.y + '%'; }
  function find(root, id) { return Array.prototype.filter.call(root.querySelectorAll('[data-token-id]'), function (item) { return item.dataset.tokenId === id; })[0]; }
  function decorations(root, state) {
    var seat, index;
    for (seat = 0; seat < 4; seat += 1) {
      var player = state.players.filter(function (entry) { return geometry.seat(state, entry.seat) === seat; })[0];
      var house = node('div', player ? 'house colour-' + player.colour : 'house idle-house'); house.dataset.seat = seat;
      if (!player) { var emblem = node('img', 'house-emblem'); emblem.src = asset('../../assets/brand/hall-of-games-emblem-silver-v3.png'); emblem.alt = ''; house.appendChild(emblem); }
      root.appendChild(house);
    }
    geometry.words.forEach(function (word) { var label = node('span', 'corner-word'); label.textContent = word.text; setPosition(label, word); root.appendChild(label); });
    for (index = 0; index < 40; index += 1) {
      var owner = state.players.filter(function (entry) { return geometry.starts[geometry.seat(state, entry.seat)] === index; })[0], cell = node('i', 'cell' + (owner ? ' start colour-' + owner.colour : ''));
      setPosition(cell, geometry.track[index]); root.appendChild(cell);
    }
    state.players.forEach(function (player) { geometry.goals[geometry.seat(state, player.seat)].forEach(function (position) { var cell = node('i', 'goal colour-' + player.colour); setPosition(cell, position); root.appendChild(cell); }); });
  }
  function render(root, state, action, enabled) {
    root.textContent = ''; decorations(root, state);
    state.tokens.forEach(function (piece) {
      var player = state.players.filter(function (entry) { return entry.id === piece.owner; })[0], number = state.tokens.filter(function (entry) { return entry.owner === piece.owner; }).indexOf(piece) + 1;
      var button = node('button', 'token-button colour-' + piece.colour + (piece.progress < 0 ? ' in-house' : '')), image = node('img');
      var allowed = enabled && state.phase === 'move' && state.turn === 'you' && state.legal.indexOf(piece.id) >= 0;
      button.type = 'button'; button.dataset.tokenId = piece.id; button.disabled = !allowed;
      button.setAttribute('aria-label', player.nick + ', Knuddel ' + number + ', ' + (piece.progress < 0 ? 'im Haus' : piece.progress >= 40 ? 'Zielmulde ' + (piece.progress - 39) : 'Laufmulde ' + (piece.progress + 1)) + (allowed ? ', ziehen' : ''));
      if (allowed) { button.className += ' selectable'; button.onclick = function () { action(piece.id); }; }
      image.src = picture(piece.colour); image.alt = ''; button.appendChild(image); setPosition(button, geometry.place(state, piece, piece.progress)); root.appendChild(button);
    });
  }
  function animate(root, state, event, done) {
    var piece = state.tokens.filter(function (entry) { return entry.id === event.token; })[0], original, mover, points, duration, elapsed = 0;
    if (!piece) { done(); return; }
    original = find(root, piece.id); if (original) { original.classList.add('animation-target'); }
    mover = node('img', 'moving-token colour-' + piece.colour); mover.src = picture(piece.colour); mover.alt = '';
    points = [geometry.place(state, piece, piece.progress)];
    if (event.type === 'hit') { points.push(geometry.place(state, piece, -1)); duration = 340; mover.classList.add('struck'); }
    else { points = points.concat(geometry.pathFor(state, piece, event.from, event.to)); duration = Math.max(1, points.length - 1) * 210; }
    setPosition(mover, points[0]); root.appendChild(mover);
    var loop = HogRuntimeActivity.animation(function (now, delta) {
      var progress, step, fraction, from, to; elapsed += delta; progress = Math.min(1, elapsed / duration); step = Math.min(points.length - 2, Math.floor(progress * (points.length - 1)));
      fraction = progress === 1 ? 1 : progress * (points.length - 1) - step; from = points[Math.max(0, step)]; to = points[Math.max(0, step + 1)];
      setPosition(mover, { x: from.x + (to.x - from.x) * fraction, y: from.y + (to.y - from.y) * fraction });
      mover.style.transform = 'translateY(' + (-Math.sin(Math.PI * fraction) * (event.type === 'hit' ? 14 : 6)) + 'px)';
      if (progress < 1) { return true; }
      mover.remove(); if (original) { original.classList.remove('animation-target'); } done(); return false;
    }); loop.start();
  }
  window.HogAergereBoard = { render: render, animate: animate, picture: picture };
}());
