// Vergrößert quadratische Bretter und führt zu einer vom Spiel gelieferten Position.
(function () {
  function create(options) {
    var viewport = options.viewport, board = options.board, zoom = 1, side = 0;
    function refresh() {
      if (!viewport.clientWidth || !viewport.clientHeight) { return; }
      var base = Math.max(Math.min(options.minimum || 400, viewport.clientWidth), Math.min(options.maximum || 760, viewport.clientWidth, viewport.clientHeight));
      var next = Math.round(base * zoom);
      if (side !== next) { side = next; board.style.width = side + 'px'; board.style.height = side + 'px'; }
      options.smaller.disabled = zoom === 1; options.larger.disabled = zoom === 2;
      options.fit.textContent = 'Ganzes Brett';
      options.fit.title = 'Ganzes Brett anzeigen · Zoom ' + Math.round(zoom * 100) + ' %';
    }
    function setZoom(value) {
      var old = side || 1, x = (viewport.scrollLeft + viewport.clientWidth / 2) / old, y = (viewport.scrollTop + viewport.clientHeight / 2) / old;
      zoom = value; refresh(); viewport.scrollLeft = Math.max(0, side * x - viewport.clientWidth / 2); viewport.scrollTop = Math.max(0, side * y - viewport.clientHeight / 2);
      if (zoom === 1) { viewport.scrollLeft = 0; viewport.scrollTop = 0; }
    }
    function focus(position) {
      var point = options.point(position); zoom = Math.max(1.5, zoom); refresh();
      viewport.scrollLeft = Math.max(0, Math.min(side - viewport.clientWidth, side * point.x / 100 - viewport.clientWidth / 2));
      viewport.scrollTop = Math.max(0, Math.min(side - viewport.clientHeight, side * point.y / 100 - viewport.clientHeight / 2));
    }
    function reveal(point) {
      if (!side || !viewport.clientWidth || !viewport.clientHeight) { return; }
      var margin = Math.min(48, viewport.clientWidth / 4, viewport.clientHeight / 4), x = side * point.x / 100, y = side * point.y / 100;
      function offset(value, scroll, length) { if (value < scroll + margin) { return value - margin; } if (value > scroll + length - margin) { return value - length + margin; } return scroll; }
      viewport.scrollLeft = Math.max(0, Math.min(Math.max(0, side - viewport.clientWidth), offset(x, viewport.scrollLeft || 0, viewport.clientWidth)));
      viewport.scrollTop = Math.max(0, Math.min(Math.max(0, side - viewport.clientHeight), offset(y, viewport.scrollTop || 0, viewport.clientHeight)));
    }
    options.smaller.onclick = function () { setZoom(Math.max(1, zoom - .5)); };
    options.larger.onclick = function () { setZoom(Math.min(2, zoom + .5)); }; options.fit.onclick = function () { setZoom(1); };
    if (window.ResizeObserver) { var observer = new ResizeObserver(refresh); observer.observe(viewport); }
    window.addEventListener('resize', refresh);
    return { refresh: refresh, reset: function () { setZoom(1); }, focus: focus, reveal: reveal };
  }
  window.HogBoardViewport = { create: create };
}());
