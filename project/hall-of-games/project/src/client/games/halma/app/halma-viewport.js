// Passt das quadratische Brett an und bietet bewusstes Vergrößern mit freiem Schwenken.
(function () {
  var table = document.getElementById('table'), viewport = document.getElementById('board-viewport'), board = document.getElementById('board'), zoom = 1;
  var smaller = document.getElementById('zoom-out'), larger = document.getElementById('zoom-in'), fit = document.getElementById('zoom-fit');
  function resize() {
    var root = document.getElementById('game'), style = window.getComputedStyle(root), available = root.clientHeight;
    Array.prototype.forEach.call(root.children, function (child) { if (child !== table) { available -= child.offsetHeight; } });
    available -= parseFloat(style.paddingTop) + parseFloat(style.paddingBottom) + parseFloat(style.rowGap) * 4;
    var side = Math.max(240, Math.min(table.clientWidth, available));
    if (window.matchMedia('(max-height:520px) and (orientation:landscape)').matches) { side = Math.max(240, Math.min(table.clientWidth, root.clientHeight - 65)); }
    table.style.height = side + 'px';
    viewport.style.width = side + 'px'; viewport.style.height = side + 'px';
    board.style.width = side * zoom + 'px'; board.style.height = side * zoom + 'px';
    smaller.disabled = zoom === 1; larger.disabled = zoom >= 2;
    fit.textContent = 'Ganzes Brett';
    fit.title = 'Ganzes Brett anzeigen · Zoom ' + Math.round(zoom * 100) + ' %';
  }
  function setZoom(value) { zoom = value; resize(); if (zoom === 1) { viewport.scrollLeft = 0; viewport.scrollTop = 0; } }
  smaller.onclick = function () { setZoom(Math.max(1, zoom - .5)); };
  larger.onclick = function () { setZoom(Math.min(2, zoom + .5)); };
  fit.onclick = function () { setZoom(1); };
  if (window.ResizeObserver) {
    var observer = new ResizeObserver(resize);
    ['game', 'players'].forEach(function (id) { observer.observe(document.getElementById(id)); });
  }
  window.addEventListener('resize', resize);
  window.HogHalmaViewport = { refresh: resize, reset: function () { setZoom(1); } };
}());
