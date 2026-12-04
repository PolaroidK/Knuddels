// Passt die Headerbar an vollständige Katalogreihen innerhalb der Plattformgrenze an.
window.HogGamesHeaderSize = {
  install: function (heights, changed, report) {
    var frame = null, opened = false, large = false, requestedHeight = null, button = document.getElementById('catalog-resize'), grid = document.getElementById('game-grid'), observer;
    try { frame = window.Client && Client.getHostFrame && Client.getHostFrame(); if (!frame || !frame.getAppViewMode || String(frame.getAppViewMode()).toUpperCase() !== 'HEADERBAR' || !frame.setSize || !heights) { frame = null; } } catch (error) { frame = null; }
    function expandedHeight() {
      var rows = [], gridBox, padding, chrome, row, height;
      if (!grid || !grid.children.length || !grid.getBoundingClientRect || !window.getComputedStyle) { return heights.expanded; }
      gridBox = grid.getBoundingClientRect();
      Array.prototype.forEach.call(grid.children, function (card) {
        var box = card.getBoundingClientRect(), previous = rows[rows.length - 1];
        if (box.height <= 0) { return; }
        if (previous && Math.abs(previous.top - box.top) < 1) { previous.bottom = Math.max(previous.bottom, box.bottom); }
        else { rows.push({ top: box.top, bottom: box.bottom }); }
      });
      if (!rows.length) { return heights.expanded; }
      padding = parseFloat(window.getComputedStyle(grid).paddingBottom) || 0;
      chrome = document.getElementById('games-toolbar').getBoundingClientRect().height + document.getElementById('catalog-footer').getBoundingClientRect().height;
      row = Math.min(2, rows.length) - 1;
      height = chrome + rows[row].bottom - gridBox.top + padding;
      // Sehr schmale Fenster zeigen eine ganze Reihe, wenn zwei die Grenze überschreiten.
      if (height > 500 && row > 0) { height = chrome + rows[0].bottom - gridBox.top + padding; }
      return Math.ceil(height);
    }
    function update() { document.body.classList.toggle('catalog-expanded', opened && large); button.textContent = large ? 'Katalog verkleinern' : 'Katalog vergrößern'; button.setAttribute('aria-expanded', String(large)); button.hidden = !frame || !opened; if (frame && opened && large) { resize(expandedHeight()); } changed(); }
    function resize(height) { height = Math.max(20, Math.min(500, height)); if (requestedHeight === height) { return; } try { frame.setSize(0, height); requestedHeight = height; } catch (error) { report('Die Kataloghöhe konnte nicht geändert werden. Du kannst die Spiele weiterhin durchscrollen.'); } }
    button.addEventListener('click', function () { if (frame) { large = !large; if (!large) { resize(heights.catalog); } update(); } });
    if (grid && window.ResizeObserver) { observer = new window.ResizeObserver(update); observer.observe(grid); }
    window.addEventListener('resize', update); update();
    return { setCatalog: function (value) { opened = value === true; large = false; if (frame) { resize(opened ? heights.catalog : heights.home); } update(); } };
  }
};
