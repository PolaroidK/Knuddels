// Spielpakete melden das persönliche Ergebnis erst nach ihrer Abschlussanimation.
(function () {
  function play(state, lost) {
    var game = document.body && document.body.getAttribute('data-game-id') || 'game';
    if (!state || !state.id || lost !== true || state.restore || !window.HogSound) { return false; }
    return HogSound.play('defeat', { key: game + ':' + state.id });
  }
  function forWinner(state) {
    return play(state, !!(state && state.phase === 'finished' && state.winner === 'opponent' && !state.abandoned && !state.resigned));
  }
  function forLeader(state) {
    var ranking = state && state.ranking || [], active, own, best;
    if (!state || state.phase !== 'finished' || !state.player || state.personalExit) { return false; }
    active = ranking.filter(function (entry) { return !entry.resigned && typeof entry.total === 'number' && isFinite(entry.total); });
    own = active.filter(function (entry) { return entry.id === state.player.id; })[0];
    if (!own || active.length < 2) { return false; }
    best = Math.max.apply(Math, active.map(function (entry) { return entry.total; }));
    return play(state, own.total < best);
  }
  if (window.HogSound) { HogSound.preload(['defeat']); }
  window.HogDefeat = { play: play, forWinner: forWinner, forLeader: forLeader };
}());
