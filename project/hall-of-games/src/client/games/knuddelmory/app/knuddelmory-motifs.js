// Jede Server-ID verweist auf eine optimierte, erst beim Aufdecken geladene Szene.
(function () {
  function source(name) { var path = name === 'plush-treasure-chest' ? 'assets/cards/scenes/variants/treasure-chest-v2.png' : 'assets/cards/scenes/' + name + '.webp'; return window.HogAssetUrl ? HogAssetUrl(path) : path; }
  window.HogMemoryMotifs = { source: source };
}());
