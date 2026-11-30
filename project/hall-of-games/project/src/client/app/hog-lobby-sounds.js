// Nur die eigene wartende Partie meldet neu hinzugekommene Mitspielende.
(function () {
  var data = window.Client && Client.pageData || {}, config = data.lobby || {}, previous = null;
  function enabled() { return config.soundEffects === true && window.HogSound; }
  function observe(state) {
    var entry;
    if (!enabled() || !state || !Array.isArray(state.games)) { return; }
    entry = state.games.filter(function (game) { return game.own || (game.players || []).indexOf(data.nick) >= 0; })[0];
    if (entry && previous && entry.id === previous.id && entry.playerCount > previous.count) {
      window.HogSound.play('player-joined', { key: config.gameId + ':' + entry.id + ':' + entry.playerCount });
    }
    previous = entry ? { id: entry.id, count: entry.playerCount } : null;
  }
  function error() { if (enabled()) { window.HogSound.play('action-error'); } }
  if (enabled()) { window.HogSound.preload(['player-joined', 'action-error']); }
  window.HogLobbySounds = { observe: observe, error: error };
}());
