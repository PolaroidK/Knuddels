// Hält den 3D-Renderer an die reale Größe seines Spielcontainers gebunden.
(function () {
  function observe(host, redraw) {
    var observer;
    if (!host || typeof ResizeObserver !== 'function') { return function () {}; }
    observer = new ResizeObserver(function () { redraw(); });
    observer.observe(host);
    return function () { observer.disconnect(); };
  }
  window.HogChessViewportResize = { observe: observe };
}());
