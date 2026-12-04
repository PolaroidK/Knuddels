// Konfigurierbare Queransicht samt Zeigerumrechnung für rechteckige Spielflächen.
(function () {
  function attach(options) {
    var root = options.element, button = options.toggle, preferWide = true, previous = '';
    root.classList.add('hog-landscape-root');
    function refresh() {
      var viewport = window.visualViewport, width = viewport ? viewport.width : window.innerWidth;
      var height = viewport ? viewport.height : window.innerHeight, narrow = width < height && width <= 700;
      var rotated = narrow && preferWide, layoutWidth = rotated ? height : width, layoutHeight = rotated ? width : height;
      var key = [width, height, rotated].join(':');
      root.dataset.hogRotated = String(rotated);
      root.dataset.hogCompact = String(layoutWidth >= layoutHeight && layoutHeight <= 600);
      root.style.setProperty('--hog-layout-width', layoutWidth + 'px');
      root.style.setProperty('--hog-layout-height', layoutHeight + 'px');
      button.hidden = !narrow;
      button.setAttribute('aria-label', rotated ? 'Hochansicht anzeigen' : 'Queransicht anzeigen');
      button.setAttribute('aria-pressed', String(rotated));
      if (previous && previous !== key) { window.dispatchEvent(new Event('hog:landscape-change')); }
      previous = key;
    }
    button.addEventListener('click', function () { preferWide = !preferWide; refresh(); });
    window.addEventListener('resize', refresh); window.addEventListener('orientationchange', refresh);
    if (window.visualViewport) { window.visualViewport.addEventListener('resize', refresh); }
    refresh();
    return { refresh: refresh, point: function (element, event, dimensions) {
      var rect = element.getBoundingClientRect(), rotated = root.dataset.hogRotated === 'true';
      return rotated ? { x: (event.clientY - rect.top) / rect.height * dimensions.width,
        y: (rect.right - event.clientX) / rect.width * dimensions.height } : {
        x: (event.clientX - rect.left) / rect.width * dimensions.width,
        y: (event.clientY - rect.top) / rect.height * dimensions.height };
    } };
  }
  window.HogLandscapeView = { attach: attach };
}());
