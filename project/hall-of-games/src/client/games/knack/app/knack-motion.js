// Snapshots nacheinander darstellen: Abgabe, Ankunft und erst danach das Ergebnis.
(function () {
  function signature(state) { return JSON.stringify([state.round, state.phase, state.turnId, state.table, state.player.hand, state.knocker, state.action && state.action.serial]); }
  function receive(render, onBusy) {
    var previous, queue = [], busy = false;
    function drain() {
      var next, changed, landed, clip, game = document.getElementById('game');
      if (busy || !queue.length) { return; }
      next = queue.shift(); changed = previous && signature(previous) !== signature(next);
      if (!changed) { previous = next; render(next); drain(); return; }
      clip = next.round !== previous.round ? 'card-shuffle' : next.action && (!previous.action || next.action.serial !== previous.action.serial) && ['swap', 'all'].indexOf(next.action.type) >= 0 ? 'card-play' : JSON.stringify(next.table) !== JSON.stringify(previous.table) ? 'card-draw' : null;
      landed = clip && !next.restore && window.HogSound ? HogSound.cue(clip) : null;
      busy = true; if (onBusy) { onBusy(true); } game.classList.toggle('hand-changing', JSON.stringify(previous.player.hand) !== JSON.stringify(next.player.hand)); game.classList.toggle('table-changing', JSON.stringify(previous.table) !== JSON.stringify(next.table)); game.classList.add('moving');
      setTimeout(function () {
        previous = next; render(next); game.classList.remove('moving'); game.classList.add('arriving');
        setTimeout(function () { game.classList.remove('arriving'); game.classList.remove('hand-changing'); game.classList.remove('table-changing'); busy = false; if (landed) { landed(); } if (onBusy) { onBusy(false); } drain(); }, 520);
      }, 240);
    }
    return function (state) { queue.push(state); drain(); };
  }
  window.HogKnackMotion = { receive: receive };
}());
