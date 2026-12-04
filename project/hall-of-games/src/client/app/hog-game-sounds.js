// Spielpakete melden ihren sichtbaren, animationsbereiten Zugzustand ausdrücklich.
(function () {
  function create(options) {
    var settings = options || {}, sound = window.HogSound, previous = null, timer = null, disposed = false, warned = '', finishedId = null, unlisten, paused = false, pauseAllowed = false, pauseGeneration = 0;
    var game = document.body && document.body.getAttribute('data-game-id') || 'game';
    function pause() { if (timer !== null) { window.clearTimeout(timer); timer = null; } }
    function suspend() { if (!paused) { paused = true; pauseAllowed = !sound || !sound.enabled || sound.enabled(); pauseGeneration = sound && sound.generation ? sound.generation() : 0; } pause(); }
    function schedule() {
      var remaining, state = previous;
      pause();
      if (disposed || !state || !state.active || !state.myTurn || !state.deadline || document.hidden || warned === state.id + ':' + state.deadline) { return; }
      remaining = state.deadline - Date.now();
      if (remaining <= 0) { return; }
      timer = window.setTimeout(function () {
        timer = null;
        if (!disposed && previous === state && !document.hidden && state.deadline > Date.now()) {
          if (sound.play('time-warning', { key: game + ':' + state.id + ':' + state.deadline })) { warned = state.id + ':' + state.deadline; }
        }
      }, Math.max(0, remaining - 5000));
    }
    function update(next) {
      var fresh, silent, victory;
      if (disposed || !next || !sound) { return; }
      silent = paused && (!pauseAllowed || sound.generation && pauseGeneration !== sound.generation()); paused = false;
      fresh = !previous || previous.id !== next.id;
      if (!next.active && next.outcome === 'won' && finishedId !== next.id) {
        finishedId = next.id;
        if (!silent && !next.restored && window.HogVictorySound) { victory = window.HogVictorySound.play({sound:!!sound.enabled()}); if (victory) { window.setTimeout(function () { victory.close(); }, 1400); } }
      }
      if (!next.active && next.outcome === 'lost' && finishedId !== next.id && !next.restored && !silent) {
        if (sound.play('defeat', { key: game + ':' + next.id })) { finishedId = next.id; }
      }
      if (next.active && fresh && !next.restored && !silent) { sound.play(settings.startSound || 'game-start', { key: game + ':' + next.id }); }
      else if (next.active && !next.restored && !silent && !fresh && previous.active && !previous.myTurn && next.myTurn) { sound.play('turn-notification'); }
      previous = { id: next.id, active: !!next.active, myTurn: !!next.myTurn, deadline: Number(next.deadline) || 0 };
      if (silent && previous.deadline) { warned = previous.id + ':' + previous.deadline; }
      schedule();
    }
    function destroy() { disposed = true; previous = null; pause(); if (unlisten) { unlisten(); } }
    if (sound && sound.onEnabledChange) { unlisten = sound.onEnabledChange(function (value) { pause(); if (!value && previous && previous.deadline) { warned = previous.id + ':' + previous.deadline; } }); }
    if (sound) { sound.preload([settings.startSound || 'game-start', 'turn-notification', 'time-warning', 'action-error', 'defeat']); }
    if (window.addEventListener) {
      window.addEventListener('pagehide', function (event) { if (event && event.persisted) { pause(); } else { destroy(); } });
      window.addEventListener('pageshow', schedule);
    }
    if (document.addEventListener) { document.addEventListener('visibilitychange', schedule); }
    return { update: update, pause: suspend, destroy: destroy, error: function () { return !!(!disposed && previous && previous.active && sound && sound.play('action-error')); } };
  }
  window.HogGameSounds = { create: create };
}());
