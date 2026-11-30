// Verwaltet die eindeutige persönliche Zuordnung zu flüchtigen Mehrpersonenpartien.
HOG.core = HOG.core || {};
HOG.core.createPlayerMatchIndex = function (index, exitField) {
  function get(id) { return index[String(id)] || null; }
  function current(game) { return game ? game.players.filter(function (entry) { return get(entry.id) === game; }) : []; }
  function release(id) {
    var game = get(id), entry = game && game.players.filter(function (player) { return player.id === String(id); })[0];
    if (!entry || game.phase !== 'finished' && !entry[exitField]) { return false; }
    delete index[String(id)]; return true;
  }
  function remove(game) { current(game).forEach(function (entry) { delete index[entry.id]; }); }
  function count() {
    var seen = {};
    return Object.keys(index).filter(function (id) { var game = index[id]; if (game.phase === 'finished' || seen[game.id]) { return false; } seen[game.id] = true; return true; }).length;
  }
  return { get: get, release: release, remove: remove, current: current, count: count };
};
