// Zentraler Katalog: Neue HOG-Spiele brauchen nur einen Eintrag und einen Launcher.
HOG.game.createGameCatalog = function (registry, access) {
  function entry(gameId) { return registry.list().filter(function (game) { return game.id === gameId; })[0] || null; }
  function available(game) { return !!game && game.hidden !== true && (!access || !access.isLocked(game.id)); }
  function list() { return registry.list().filter(available); }
  function open(user, gameId) { var game = entry(gameId); if (!available(game)) { if (game && game.hidden !== true && access) { access.deny(user, gameId); } return null; } return registry.open(user, gameId); }
  return { list: list, has: registry.has, open: open };
};
