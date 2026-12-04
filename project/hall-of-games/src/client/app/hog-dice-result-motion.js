// Bewegt gelandete 3D-Würfel in ihre Ergebnisplätze und gibt sie anschließend frei.
(function () {
  var rowMotionMs = 620, resizeObserver = null;
  function unwatch() {
    if (resizeObserver) { resizeObserver.disconnect(); resizeObserver = null; }
  }
  function watch(entries, refresh) {
    var hosts = [];
    unwatch();
    if (!window.ResizeObserver) { return; }
    entries.forEach(function (entry) {
      if (!hosts.some(function (item) { return item.host === entry.host; })) {
        hosts.push({ host: entry.host, width: entry.host.clientWidth, height: entry.host.clientHeight });
      }
    });
    resizeObserver = new window.ResizeObserver(function () {
      var changed = false;
      hosts.forEach(function (item) {
        var width = item.host.clientWidth, height = item.host.clientHeight;
        if (width !== item.width || height !== item.height) {
          item.width = width; item.height = height; changed = true;
        }
      });
      if (changed) { refresh(); }
    });
    hosts.forEach(function (item) { resizeObserver.observe(item.host); });
  }
  function align(entry) {
    var size = entry.size, element = entry.model.element, host, die, style, width, height;
    element.style.position = 'absolute';
    host = entry.host.getBoundingClientRect(); die = entry.die.getBoundingClientRect();
    var left = Math.round(die.left - host.left + (entry.host.scrollLeft || 0) + (die.width - size * 1.18) / 2), top = Math.round(die.top - host.top + (entry.host.scrollTop || 0) + (die.height - size * 1.45) / 2 - 5);
    style = window.getComputedStyle ? window.getComputedStyle(entry.host) : {};
    width = entry.host.clientWidth; height = entry.host.clientHeight;
    if (/auto|scroll/.test(style.overflowX)) { width = Math.max(width, entry.host.scrollWidth || 0); }
    if (/auto|scroll/.test(style.overflowY)) { height = Math.max(height, entry.host.scrollHeight || 0); }
    if (width) { left = Math.max(0, Math.min(left, width - Math.round(size * 1.18))); }
    if (height) { top = Math.max(0, Math.min(top, height - Math.round(size * 1.45))); }
    element.style.left = left + 'px'; element.style.top = top + 'px'; element.style.margin = '0'; element.style.zIndex = '2';
    return { left: host.left + left, top: host.top + top, width: size * 1.18 };
  }
  function move(element, landing, left, top, width) {
    var dx, dy, scale, frame = window.requestAnimationFrame || function (callback) { setTimeout(callback, 0); };
    if (!landing) { return; }
    dx = Math.round(landing.left - left); dy = Math.round(landing.top - top);
    scale = Math.max(0.6, Math.min(1.65, landing.width / width));
    element.style.opacity = '.98'; element.style.transform = 'translate3d(' + dx + 'px,' + dy + 'px,0) scale(' + scale.toFixed(3) + ')';
    frame(function () {
      element.style.transition = 'transform ' + rowMotionMs + 'ms cubic-bezier(.18,.82,.2,1),opacity 160ms ease-out';
      element.style.opacity = '1'; element.style.transform = 'translate3d(0,0,0) scale(1)';
    });
  }
  function place(model, die, placement) {
    var reveal = function () { if (window.HogDice3DValueHighlight) { window.HogDice3DValueHighlight.mark(model, placement.face); } };
    move(model.element, placement.landing, placement.left, placement.top, placement.width);
    if (placement.landing) { setTimeout(reveal, rowMotionMs); } else { reveal(); }
    if (placement.landing) { die.style.pointerEvents = 'none'; setTimeout(function () { die.style.pointerEvents = ''; }, rowMotionMs); }
    else { die.style.pointerEvents = ''; }
  }
  function ready(callback, current) { setTimeout(function () { if (current()) { callback(); } }, rowMotionMs); }
  window.HogDiceResultMotion = { align: align, place: place, ready: ready, watch: watch, unwatch: unwatch };
}());
