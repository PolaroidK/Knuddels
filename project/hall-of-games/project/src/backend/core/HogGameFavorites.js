// Speichert nur gueltige Katalog-IDs je Nutzer; Spielmetadaten bleiben zentral im Katalog.
HOG.game.createGameFavorites = function (catalog) {
  var KEY = 'hog.favourite-game-ids';
  function list(user) {
    var stored = user.getPersistence().getObject(KEY, []);
    if (!Array.isArray(stored)) { return []; }
    return stored.filter(function (gameId, index) {
      return typeof gameId === 'string' && catalog.has(gameId) && stored.indexOf(gameId) === index;
    });
  }
  function toggle(user, gameId) {
    var current = list(user), next;
    if (!catalog.has(gameId)) { return current; }
    next = current.indexOf(gameId) === -1 ? current.concat(gameId) : current.filter(function (id) { return id !== gameId; });
    user.getPersistence().setObject(KEY, next);
    return next;
  }
  return { list: list, toggle: toggle };
};
