(function () {
  var played = {};
  function details(state, options) { var copy = {}, key; options = options || {}; for (key in options) { if (Object.prototype.hasOwnProperty.call(options, key)) { copy[key] = options[key]; } } copy.reason = copy.reason || state && (state.notice || state.reason) || ''; return copy; }
  function playFinished(key, options) { if (!played[key] && window.HogVictoryFireworks) { played[key] = true; HogVictoryFireworks.play(options); } }
  function playForWinner(state, options) { if (state && state.phase === 'finished' && state.winner === 'you') { playFinished(String(state.id || 'winner'), details(state, options)); } }
  function playForLeader(state, options) { var ranking = state && state.ranking || [], active = ranking.filter(function (entry) { return !entry.resigned; }), first = active[0], tied; if (!state || state.phase !== 'finished' || !first || !state.player) { return; } tied = active.filter(function (entry) { return entry.total === first.total; }); if (first.id === state.player.id && tied.length === 1) { playFinished(String(state.id || 'leader'), details(state, options)); } }
  function playForSoloCompletion(state, options) { if (state && state.phase === 'finished' && state.solo === true && state.abandoned !== true) { playFinished(String(state.id || 'solo'), details(state, options)); } }
  window.HogVictory = { playForWinner: playForWinner, playForLeader: playForLeader, playForSoloCompletion: playForSoloCompletion };
}());
