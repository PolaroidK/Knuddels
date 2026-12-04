// Rendert den Katalog, erhält Position/Fokus und macht seine Fortsetzung sichtbar.
window.HogGameCatalogView = {
  create: function (send, showMenu) {
    var grid = document.getElementById('game-grid'), root = document.getElementById('games-catalog'), progress = document.getElementById('catalog-progress'), more = document.getElementById('catalog-more'), note = document.getElementById('catalog-note'), action = document.getElementById('catalog-note-action'), positions = { all: 0, favourites: 0 }, previousView = '', rememberedFocus = null, lastModel = null, retry;
    function cards() { return Array.prototype.slice.call(grid.children); }
    function update() {
      if (!lastModel || root.hidden) { return; }
      var all = cards(), box = root.getBoundingClientRect(), visible = all.filter(function (card) { var item = card.getBoundingClientRect(), overlap = Math.min(item.bottom, box.bottom) - Math.max(item.top, box.top); return overlap >= Math.min(item.height, root.clientHeight) * .4; }), first = visible.length ? all.indexOf(visible[0]) + 1 : 0, last = visible.length ? all.indexOf(visible[visible.length - 1]) + 1 : 0, overflow = root.scrollHeight > root.clientHeight + 2, atEnd = root.scrollTop + root.clientHeight >= root.scrollHeight - 2;
      progress.textContent = all.length ? first + (last > first ? '–' + last : '') + ' von ' + all.length + ' Spielen' : '';
      more.hidden = !overflow || !all.length; more.disabled = atEnd; more.textContent = atEnd ? 'Alle Spiele erreicht' : 'Weitere Spiele ↓';
    }
    function move(direction) { var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; root.scrollTo({ top: direction === 'start' ? 0 : direction === 'end' ? root.scrollHeight : root.scrollTop + root.clientHeight * .85, behavior: reduced ? 'auto' : 'smooth' }); }
    function render(model) {
      var entries = model.games.filter(function (game) { return model.view !== 'favourites' || model.favourites.indexOf(game.id) >= 0; }), active = document.activeElement, old = cards(), card = active && active.closest && active.closest('.game-card'), focus;
      if (previousView) { positions[previousView] = root.scrollTop; }
      if (card && grid.contains(card)) { rememberedFocus = { id: card.getAttribute('data-game-id'), index: old.indexOf(card), favourite: active.classList.contains('game-favourite') }; }
      focus = rememberedFocus; previousView = model.view; lastModel = model; retry = model.retry; grid.textContent = '';
      entries.forEach(function (game) { try { HogGameCatalogCards.addGame(grid, game, send, showMenu, model.favourites.indexOf(game.id) >= 0, !!model.pending); } catch (error) { HogGameCatalogCards.addFallbackGame(grid, game, send); } });
      grid.hidden = !entries.length; note.hidden = entries.length > 0 && !model.error;
      document.getElementById('catalog-note-title').textContent = model.error ? 'Spiele konnten nicht geladen werden' : !model.loaded ? 'Spiele werden geladen …' : model.view === 'favourites' ? 'Deine Favoriten warten auf dich' : 'Noch keine Spiele verfügbar';
      document.getElementById('catalog-note-detail').textContent = model.error ? 'Prüfe die Verbindung und versuche es erneut.' : !model.loaded ? 'Einen Moment bitte.' : model.view === 'favourites' ? 'Markiere Spiele über den Stern im Katalog.' : 'Versuche, den Katalog erneut zu laden.';
      action.hidden = !model.loaded && !model.error; action.textContent = model.view === 'favourites' && !model.error ? 'Alle Spiele ansehen' : 'Erneut laden';
      if (model.error && !entries.length) { grid.hidden = true; }
      if (focus && !model.pending && (grid.contains(document.activeElement) || document.activeElement === document.body)) {
        var next = cards().filter(function (item) { return item.getAttribute('data-game-id') === focus.id; })[0] || cards()[Math.min(focus.index, entries.length - 1)];
        if (next) { next.querySelector(focus.favourite ? '.game-favourite' : '.game-open').focus({ preventScroll: true }); } else if (!action.hidden) { action.focus({ preventScroll: true }); } rememberedFocus = null;
      }
      root.scrollTop = positions[model.view] || 0; update(); if (window.requestAnimationFrame) { window.requestAnimationFrame(update); }
    }
    more.addEventListener('click', function () { move('next'); }); root.addEventListener('scroll', update); window.addEventListener('resize', update);
    grid.addEventListener('keydown', function (event) { if (event.target !== grid || ['End', 'Home', 'PageDown'].indexOf(event.key) < 0) { return; } event.preventDefault(); move(event.key === 'End' ? 'end' : event.key === 'Home' ? 'start' : 'next'); });
    action.addEventListener('click', function () { if (lastModel.view === 'favourites' && !lastModel.error) { lastModel.showAll(); } else if (retry) { retry(); } });
    return { render: render, update: update };
  }
};
