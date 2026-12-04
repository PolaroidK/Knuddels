// Steuert sichtbare Animationsarbeit gemeinsam, ohne Spielregeln oder Eingaben zu beeinflussen.
(function () {
  function visible() { return !document.hidden && document.visibilityState !== 'hidden'; }
  function animation(work) {
    var active = false, handle = null, last = 0;
    function schedule() { if (active && visible() && handle === null) { handle = window.requestAnimationFrame(tick); } }
    function tick(now) {
      var elapsed;
      handle = null;
      if (!active || !visible()) { last = 0; return; }
      elapsed = last ? Math.min(50, Math.max(0, now - last)) : 0;
      last = now;
      if (work(now, elapsed) !== false) { schedule(); } else { active = false; last = 0; }
    }
    function start() { if (active) { return; } active = true; last = 0; schedule(); }
    function stop() { active = false; last = 0; if (handle !== null) { window.cancelAnimationFrame(handle); handle = null; } }
    document.addEventListener('visibilitychange', function () { if (!visible()) { last = 0; if (handle !== null) { window.cancelAnimationFrame(handle); handle = null; } } else { schedule(); } });
    return { start: start, stop: stop, active: function () { return active; } };
  }
  function interval(work, delay) {
    var active = true, handle = null;
    function schedule() { if (active) { handle = window.setTimeout(tick, delay); } }
    function tick() { handle = null; if (active && visible()) { work(); } schedule(); }
    schedule();
    return { stop: function () { active = false; if (handle !== null) { window.clearTimeout(handle); handle = null; } } };
  }
  window.HogRuntimeActivity = { visible: visible, animation: animation, interval: interval };
}());
