// Das Katalogmotiv ist eine eigene Bitmap. Das Spiel-Asset bleibt unverändert.
(function () {
  function asset(path) { return window.HogAssetUrl ? HogAssetUrl(path) : path; }
  function create() {
    var visual = document.createElement('img');
    visual.className = 'game-art knuffeln-catalog-art'; visual.src = asset('assets/game-art/knuffeln-catalog-card-v2.png'); visual.alt = ''; visual.setAttribute('aria-hidden', 'true');
    return visual;
  }
  window.HogKnuffelnCatalogArt = { create: create };
}());
