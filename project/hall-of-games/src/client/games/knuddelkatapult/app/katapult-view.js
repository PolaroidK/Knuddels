// Die breite Spielwelt beginnt auf schmalen Geräten in der vollständigen Queransicht.
(function () {
  window.HogKatapultView = HogLandscapeView.attach({ element: document.querySelector('main'), toggle: document.getElementById('view-toggle') });
}());
