// Verwaltet ausschließlich die Bildserien des gemeinsamen 3D-Würfelrenderers.
(function (root) {
  var COLORS = ['red', 'blue', 'green', 'yellow', 'white', 'pink', 'turquoise', 'orange', 'purple'];
  var defaults = { basePath: 'assets/dice/hog-classic-3d/', prefix: 'hog-classic-3d-', ext: '.png' };
  var config = { basePath: defaults.basePath, prefix: defaults.prefix, ext: defaults.ext }, preloaded = {};
  function setConfig(set) {
    if (set === 'player') { return { basePath:'../../assets/dice/player/', prefix:'knuddelkreuz-', sharedColors:{ yellow:{ basePath:'../../assets/dice/hog-classic-3d/', prefix:'hog-classic-3d-' } } }; }
    return { basePath:'../../assets/dice/hog-classic-3d/', prefix:'hog-classic-3d-', sharedColors:null };
  }
  function url(color, face) { var path = root.HogDiceAssetPath(config, color, face); return root.HogAssetUrl ? root.HogAssetUrl(path) : path; }
  function preload(colors) { var list = colors ? (typeof colors === 'string' ? [colors] : colors) : COLORS; list.forEach(function (color) { for (var face = 1; face <= 6; face += 1) { var key = color + face; if (!preloaded[key]) { var image = new Image(); image.src = url(color, face); preloaded[key] = image; } } }); }
  function configure(values) { Object.keys(values || {}).forEach(function (key) { config[key] = values[key]; }); }
  root.HogDice3DAssets = { setConfig: setConfig, colors: COLORS, url: url, preload: preload, configure: configure };
}(typeof window !== 'undefined' ? window : this));
