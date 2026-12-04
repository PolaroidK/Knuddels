// Spielt genau eine sichtbare Bewegung oder Feldmeldung mit pausierbarer Laufzeit ab.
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
  function show(panel, elapsed) {
    var opacity = Math.max(0, Math.min(1, elapsed / 180, (1200 - elapsed) / 250));
    panel.classList.add('show'); panel.style.opacity = String(opacity); panel.style.transform = 'translateY(' + ((1 - opacity) * 8) + 'px)';
  }
  function notice(root, event, done) {
    var panel = HogGansBoard.panel(root, event), elapsed = 0; if (!panel) { wait(180, done); return; }
    run(function (delta) { elapsed += delta; show(panel, elapsed); if (elapsed < 1200) { return true; } panel.remove(); return false; }, done);
  }
  function move(root, state, event, done) {
    var token = Array.prototype.filter.call(root.querySelectorAll('[data-player-id]'), function (node) { return node.dataset.playerId === event.player; })[0];
    if (!token || event.from === undefined || event.to === undefined) { notice(root, event, done); return; }
    var motion = HogGansMotion, panel = HogGansBoard.panel(root, event), special = ['bridge', 'maze', 'death', 'firstNine'].indexOf(event.type) >= 0;
    var route = special ? [event.to] : motion.steps(event.from, event.to, event.via), segments = [], elapsed = 0, total = 0, previous = event.from;
    route.forEach(function (target) { var duration = special ? motion.special(event.type) : motion.duration(root, previous, target);
      segments.push({ from: HogGansBoard.point(previous), to: HogGansBoard.point(target), start: total, duration: duration });
      total += duration + (special ? 320 : motion.landing(event.type)); previous = target;
    });
    if (segments.length) {
      segments[0].from = { x: parseFloat(token.style.left), y: parseFloat(token.style.top) };
      segments[segments.length - 1].to = HogGansBoard.destination(state, event);
    }
    token.classList.add('moving', event.type);
    run(function (delta) {
      elapsed += delta;
      var segment = segments.filter(function (part, index) { return elapsed < (segments[index + 1] ? segments[index + 1].start : total); })[0] || segments[segments.length - 1];
      if (segment) {
        var t = Math.max(0, Math.min(1, (elapsed - segment.start) / segment.duration)), eased = t * t * (3 - 2 * t);
        HogGansBoard.place(token, { x: segment.from.x + (segment.to.x - segment.from.x) * eased, y: segment.from.y + (segment.to.y - segment.from.y) * eased });
        if (track) { track({ x: parseFloat(token.style.left), y: parseFloat(token.style.top) }); }
        token.style.transform = 'translateY(' + (-Math.sin(t * Math.PI) * (special ? 18 : 8)) + 'px)';
      }
      if (panel) { show(panel, elapsed); if (elapsed >= 1200) { panel.remove(); panel = null; } }
      if (elapsed < Math.max(total, panel ? 1200 : 0)) { return true; }
      token.classList.remove('moving', event.type); token.style.transform = ''; return false;
    }, done);
  }
  window.HogGansAnimation = { move: move, announce: notice, wait: wait, track: function (work) { track = work; } };
}());
