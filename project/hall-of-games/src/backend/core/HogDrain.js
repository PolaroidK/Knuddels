// Sperrt neue Partien, bis die Registry keine laufenden Spiele mehr meldet.
HOG.core.createHogDrain = function (registry) {
  var draining = false;
  return {
    start: function () { if (draining) { return false; } draining = true; registry.beginDrain(); return true; },
    isDraining: function () { return draining; },
    hasActiveGames: function () { return registry.hasActiveGames(); },
    notifyShutdown: function () { registry.notifyShutdown(); }
  };
};
