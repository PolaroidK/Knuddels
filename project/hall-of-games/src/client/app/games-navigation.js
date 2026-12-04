// Gruppiert die vorhandenen Spielerfunktionen und führt den Fokus im Mehr-Menü.
window.HogGamesNavigation = {
  install: function (send) {
    var more = document.getElementById('games-more-toggle'), panel = document.getElementById('games-secondary'), opened = false;
    function compact() { return window.innerWidth <= 1150; }
    function buttons() { return Array.prototype.filter.call(panel.querySelectorAll('button'), function (button) { return !button.disabled && !button.hidden; }); }
    function update() { if (!compact()) { opened = false; } more.hidden = !compact(); panel.hidden = compact() && !opened; more.setAttribute('aria-expanded', String(opened)); document.body.classList.toggle('secondary-open', opened); }
    function close(restore) { var wasOpen = opened; opened = false; update(); if (wasOpen && restore && !more.hidden) { more.focus(); } }
    function open(last) { opened = true; update(); var controls = buttons(); if (controls.length) { controls[last ? controls.length - 1 : 0].focus(); } }
    more.addEventListener('click', function () { if (opened) { close(true); } else { open(false); } });
    more.addEventListener('keydown', function (event) { if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); open(event.key === 'ArrowUp'); } });
    Array.prototype.forEach.call(panel.querySelectorAll('[data-menu-area]'), function (button) { button.addEventListener('click', function () { close(false); send('hog:menu:open', { area: button.dataset.menuArea }); }); });
    panel.addEventListener('keydown', function (event) {
      if (!opened || ['ArrowDown', 'ArrowUp', 'Home', 'End'].indexOf(event.key) < 0) { return; }
      var controls = buttons(), index = controls.indexOf(document.activeElement); event.preventDefault();
      index = event.key === 'Home' ? 0 : event.key === 'End' ? controls.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : controls.length - 1)) % controls.length;
      if (controls[index]) { controls[index].focus(); }
    });
    document.addEventListener('keydown', function (event) { if (event.key === 'Escape' && opened) { event.preventDefault(); close(true); } });
    document.addEventListener('click', function (event) { if (opened && !panel.contains(event.target) && !more.contains(event.target)) { close(false); } });
    document.addEventListener('focusin', function (event) { if (opened && !panel.contains(event.target) && event.target !== more) { close(false); } });
    window.addEventListener('resize', update); update();
    return { close: close, update: update };
  }
};
