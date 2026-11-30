// Hält die nutzbare WebApp-Fläche unabhängig von Browserleisten und Ausrichtung bereit.
(function () {
  var root = document.documentElement;
  function value(number) { return Math.max(0, Math.round(Number(number) || 0)) + 'px'; }
  function update() {
    var viewport = window.visualViewport, width = viewport ? viewport.width : window.innerWidth, height = viewport ? viewport.height : window.innerHeight;
    root.style.setProperty('--hog-view-width', value(width));
    root.style.setProperty('--hog-view-height', value(height));
    root.style.setProperty('--hog-view-top', value(viewport ? viewport.offsetTop : 0));
    root.style.setProperty('--hog-view-left', value(viewport ? viewport.offsetLeft : 0));
    root.style.setProperty('--hog-safe-top', 'env(safe-area-inset-top, 0px)');
    root.style.setProperty('--hog-safe-right', 'env(safe-area-inset-right, 0px)');
    root.style.setProperty('--hog-safe-bottom', 'env(safe-area-inset-bottom, 0px)');
    root.style.setProperty('--hog-safe-left', 'env(safe-area-inset-left, 0px)');
  }
  update();
  window.addEventListener('resize', update);
  window.addEventListener('orientationchange', update);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', update);
    window.visualViewport.addEventListener('scroll', update);
  }
  window.HogGameViewport = { update: update };
}());
