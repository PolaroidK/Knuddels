// Gemeinsame Queransicht für alle Poolvarianten, mit freiwilliger Hochansicht.
(function () {
  var shell = document.querySelector('.app-shell'), header = document.querySelector('.topbar'), close = document.getElementById('lobby-close');
  var button = document.createElement('button'), preference = 'wide', previous = '';
  button.type = 'button'; button.className = 'pool-view-toggle'; button.textContent = '↻';
  header.insertBefore(button, close);
  function update() {
    var viewport = window.visualViewport, width = viewport ? viewport.width : window.innerWidth, height = viewport ? viewport.height : window.innerHeight;
    var narrow = width < height && width <= 700, rotated = narrow && preference === 'wide', wide = rotated || width >= height;
    var key = [width, height, rotated].join(':');
    shell.dataset.poolView = wide ? 'wide' : 'portrait'; shell.dataset.poolRotated = String(rotated);
    shell.style.setProperty('--pool-width', (rotated ? height : width) + 'px');
    shell.style.setProperty('--pool-height', (rotated ? width : height) + 'px');
    button.hidden = !narrow; button.title = rotated ? 'Hochansicht anzeigen' : 'Queransicht anzeigen';
    button.setAttribute('aria-label', button.title); button.setAttribute('aria-pressed', String(rotated));
    if (previous && previous !== key) { window.dispatchEvent(new Event('hog:pool-view-change')); }
    previous = key;
  }
  button.addEventListener('click', function () { preference = shell.dataset.poolRotated === 'true' ? 'portrait' : 'wide'; update(); });
  window.addEventListener('resize', update); window.addEventListener('orientationchange', update);
  if (window.visualViewport) { window.visualViewport.addEventListener('resize', update); }
  update();
}());
