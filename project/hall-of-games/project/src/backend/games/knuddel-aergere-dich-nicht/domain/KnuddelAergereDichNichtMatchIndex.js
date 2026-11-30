// Hält die Zuordnung laufender und noch sichtbarer abgeschlossener Partien zu ihren Personen.
HOG.game.createKnuddelAergereDichNichtMatchIndex = function () {
  var games = {};
  function remove(game) { if (game) { game.players.forEach(function (entry) { if (games[entry.id] === game) { delete games[entry.id]; } }); } }
  function release(playerId) {
    var game = games[String(playerId)];
    if (!game || game.phase !== 'finished') { return; }
    delete games[String(playerId)];
    game.players.filter(function (entry) { return entry.computer; }).forEach(function (entry) { if (games[entry.id] === game) { delete games[entry.id]; } });
  }
  function count() {
    var seen = {};
    return Object.keys(games).filter(function (key) { var game = games[key]; if (game.phase === 'finished' || seen[game.id]) { return false; } seen[game.id] = true; return true; }).length;
  }
  return { get: function (playerId) { return games[String(playerId)] || null; }, register: function (game) { game.players.forEach(function (entry) { games[entry.id] = game; }); }, remove: remove, release: release, count: count };
};
