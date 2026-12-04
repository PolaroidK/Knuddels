// Kontextmenü ergänzt die direkte Sternaktion und hält Tastaturfokus nachvollziehbar.
(function () {
  function create(isFavourite, send) {
    var previous = null;
    function menu() { return document.getElementById('game-context-menu'); }
    function hide(restore) { var current = menu(); if (current) { current.hidden = true; current.removeAttribute('data-game-id'); } if (restore && previous && previous.isConnected) { previous.focus(); } }
    function enabled() { return Array.prototype.filter.call(menu().querySelectorAll('button'), function (button) { return !button.disabled; }); }
    function show(game, event) {
      var current = menu(), selected = isFavourite(game), box;
      if (!current) { return; }
      previous = event.currentTarget || document.activeElement; current.querySelector('[data-favourite-action="add"]').disabled = selected; current.querySelector('[data-favourite-action="remove"]').disabled = !selected; current.dataset.gameId = game.id; current.hidden = false; box = current.getBoundingClientRect();
      current.style.left = Math.max(6, Math.min(event.clientX, window.innerWidth - box.width - 6)) + 'px'; current.style.top = Math.max(6, Math.min(event.clientY, window.innerHeight - box.height - 6)) + 'px'; if (enabled()[0]) { enabled()[0].focus(); }
    }
    function bind() {
      var current = menu(); if (!current) { return; }
      current.addEventListener('click', function (event) { var control = event.target.closest('[data-favourite-action]'), gameId = current.dataset.gameId; if (!control || control.disabled || !gameId) { return; } hide(true); send('hog:toggle-favourite', { gameId: gameId }); });
      current.addEventListener('keydown', function (event) { if (['ArrowDown', 'ArrowUp', 'Home', 'End'].indexOf(event.key) < 0) { return; } event.preventDefault(); var controls = enabled(), index = controls.indexOf(document.activeElement); index = event.key === 'Home' ? 0 : event.key === 'End' ? controls.length - 1 : (index + 1) % controls.length; if (controls[index]) { controls[index].focus(); } });
      document.addEventListener('click', function (event) { if (!current.contains(event.target)) { hide(false); } });
      document.addEventListener('keydown', function (event) { if (event.key === 'Escape' && !current.hidden) { event.preventDefault(); hide(true); } });
    }
    return { bind: bind, hide: hide, show: show };
  }
  window.HogGameFavouriteMenu = { create: create };
}());
