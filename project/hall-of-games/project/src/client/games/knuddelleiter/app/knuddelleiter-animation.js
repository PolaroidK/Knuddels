// Führt Feldschritte und die vermessenen Leitern-/Schlangenkurven mit sichtbarer Laufzeit aus.
(function () {
  var clock, work, track;
  function run(step, done) {
    if (!clock) { clock = HogRuntimeActivity.animation(function (now, delta) {
      if (work && work(delta) !== false) { return true; }
      clock.stop(); var complete = work && work.done; work = null; if (complete) { complete(); } return !!work;
    }); }
    work = step; work.done = done; clock.start();
  }
  function wait(duration, done) { var elapsed = 0; run(function (delta) { elapsed += delta; return elapsed < duration; }, done); }
  function announce(root, event, done) {
    var panel = HogLeiterBoard.panel(root, event), elapsed = 0;
    run(function (delta) { elapsed += delta; if (elapsed < 1200) { return true; } if (panel) { panel.remove(); } return false; }, done);
  }
  function move(root, state, event, done) {
    var token = Array.prototype.filter.call(root.querySelectorAll('[data-player-id]'), function (node) { return node.dataset.playerId === event.player; })[0];
    if (!token) { wait(0, done); return; }
    var route = event.type !== 'move' && HogLeiterGeometry.route(event.from), positions = [], count = Math.abs(event.to - event.from), elapsed = 0, panel = HogLeiterBoard.panel(root, event);
    var source = { x: parseFloat(token.style.left), y: parseFloat(token.style.top) }, target = HogLeiterBoard.destination(state, event), total = route ? 1800 : Math.max(1, count) * 240;
    if (route) { positions = route.points.slice(); positions[0] = source; positions[positions.length - 1] = target; }
    else { positions.push(source); for (var field = event.from + 1; field <= event.to; field++) { positions.push(HogLeiterGeometry.point(field)); } positions[positions.length - 1] = target; }
    token.classList.add('moving', event.type);
    run(function (delta) {
      elapsed += delta; var t = Math.min(1, elapsed / total), location, hop = 0;
      if (route) { location = HogLeiterGeometry.along(positions, t * t * (3 - 2 * t)); }
      else { var index = Math.min(positions.length - 2, Math.floor(elapsed / 240)), step = Math.min(1, (elapsed - index * 240) / 200), eased = step * step * (3 - 2 * step);
        location = { x: positions[index].x + (positions[index + 1].x - positions[index].x) * eased, y: positions[index].y + (positions[index + 1].y - positions[index].y) * eased }; hop = -Math.sin(step * Math.PI) * 8;
      }
      HogLeiterBoard.place(token, location); if (track) { track(location); } token.style.transform = 'translateY(' + hop + 'px)';
      if (elapsed < total) { return true; }
      HogLeiterBoard.place(token, target); token.classList.remove('moving', event.type); token.style.transform = ''; if (panel) { panel.remove(); } return false;
    }, done);
  }
  window.HogLeiterAnimation = { move: move, announce: announce, wait: wait, track: function (work) { track = work; } };
}());
