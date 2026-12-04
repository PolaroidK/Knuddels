// Zeichnet ausschließlich dynamische Rennfiguren auf dem fertig gerenderten Brett.
(function () {
  function asset(path) { var source = '../../assets/' + path; return window.HogAssetUrl ? HogAssetUrl(source) : source; }
  function picture(colour) { return asset(colour === 'orange' || colour === 'blue' ? 'figures/race/knuddelrennen-runner-' + colour + '.png' : 'figures/full/knuddel-' + colour + '.png'); }
  function point(lane, position) { var route = window.HogRennenLanes[lane], index = Math.max(0, Math.min(position, route.slots.length - 1)); return { x: route.slots[index], y: route.y }; }
  function place(element, lane, position) { var at = point(lane, position); element.style.left = at.x + '%'; element.style.top = at.y + '%'; }
  function find(root, id) { return Array.prototype.filter.call(root.querySelectorAll('[data-player-id]'), function (image) { return image.dataset.playerId === id; })[0]; }
  function render(root, state) {
    state.players.filter(function (player) { return player.lane; }).forEach(function (player) {
      var image = find(root, player.id), length = window.HogRennenLanes[player.lane].slots.length - 1;
      if (!image) { image = document.createElement('img'); image.dataset.playerId = player.id; image.src = picture(player.colour); root.appendChild(image); }
      image.className = 'race-runner colour-' + player.colour + (player.active ? '' : ' resigned');
      image.alt = player.nick + ', Bahn ' + player.lane + ', ' + player.position + ' von ' + length + ' Treffern bis zum Ziel';
      image.dataset.position = player.position || 0; image.dataset.lane = player.lane; place(image, player.lane, player.position || 0);
    });
  }
  function animate(root, state, event, done) {
    var element = find(root, event.player), from, to, elapsed = 0;
    if (!element || event.type !== 'move') { done(); return; }
    from = point(event.lane, event.from); to = point(event.lane, event.to); element.classList.add('moving');
    var loop = HogRuntimeActivity.animation(function (now, delta) {
      var progress; elapsed += delta; progress = Math.min(1, elapsed / 700);
      element.style.left = from.x + (to.x - from.x) * progress + '%';
      element.style.top = from.y + (to.y - from.y) * progress + '%';
      element.style.transform = 'translateY(' + (-Math.sin(Math.PI * progress) * 7) + 'px)';
      if (progress < 1) { return true; }
      element.style.transform = ''; element.classList.remove('moving'); element.dataset.position = event.to; done(); return false;
    });
    loop.start();
  }
  window.HogRennenBoard = { render: render, animate: animate, picture: picture };
}());
