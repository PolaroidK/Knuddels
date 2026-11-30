// Löst ausgeschiedene Personen, ohne deren laufenden Mitspielenden eine neue Partie zu nehmen.
HOG.game.createMauMauGameLifecycle = function (games) {
  function remove(game) {
    if (!game) { return; }
    game.players.forEach(function (entry) { if (games[entry.id] === game) { delete games[entry.id]; } });
  }
  function releasePlayer(playerId) {
    var id = String(playerId), game = games[id], entry = game && game.players.filter(function (item) { return item.id === id; })[0];
    if (!entry || game.phase !== 'finished' && !entry.resigned) { return false; }
    delete games[id]; return true;
  }
  function activeGameCount() {
    var seen = {};
    return Object.keys(games).filter(function (id) {
      var game = games[id];
      if (game.phase === 'finished' || seen[game.id]) { return false; }
      seen[game.id] = true; return true;
    }).length;
  }
  return { remove: remove, releasePlayer: releasePlayer, activeGameCount: activeGameCount };
};
