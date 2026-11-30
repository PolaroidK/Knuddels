// Spielzustände bleiben für die Dauer ihrer Kartenreaktion sichtbar, auch bei schnellen Folgeereignissen.
(function () {
  function connect(render) {
    var previous, queue = [], busy = false, sounds = window.HogGameSounds && window.HogGameSounds.create({ startSound: 'card-shuffle' });
    if (window.HogSound) { window.HogSound.preload(['card-draw', 'card-play', 'card-shuffle']); }
    function advance() {
      var next = queue.shift(), old = previous, changed;
      if (!next) { busy = false; return; }
      if (sounds) { sounds.pause(); }
      busy = true; previous = next; render(next);
      changed = old && old.id === next.id;
      if (changed) {
        if (window.HogSound) {
          if (old.top.id !== next.top.id) { window.HogSound.play('card-play'); }
          else if (next.players.some(function (after) { var before = old.players.filter(function (entry) { return entry.id === after.id; })[0]; return before && after.handCount > before.handCount; })) { window.HogSound.play('card-draw'); }
        }
        if (old.top.id !== next.top.id && old.turn === 'you') { document.querySelector('#discard img').classList.add('from-own'); }
        Array.prototype.forEach.call(document.querySelectorAll('[data-card]'), function (node) {
          if (!old.player.hand.some(function (card) { return card.id === node.getAttribute('data-card'); })) { node.classList.add('dealt'); }
        });
        Array.prototype.forEach.call(document.querySelectorAll('[data-player]'), function (node) {
          var id = node.getAttribute('data-player'), before = old.players.filter(function (p) { return p.id === id; })[0], after = next.players.filter(function (p) { return p.id === id; })[0];
          if (before && after && after.handCount > before.handCount) { node.classList.add('drew'); }
          if (before && after && !before.mauCalled && after.mauCalled) { node.classList.add('called'); }
        });
        if (old.currentSuit !== next.currentSuit) { document.getElementById('suit').classList.add('changed'); }
      }
      setTimeout(function () {
        if (!queue.length && sounds) { sounds.update({ id: next.id, active: next.phase === 'active' && !next.players.some(function (entry) { return entry.id === next.player.id && entry.resigned; }), myTurn: next.turn === 'you', deadline: next.turnDeadline, restored: next.restore, outcome: next.phase === 'finished' ? next.winner === 'opponent' ? 'lost' : next.winner === 'you' ? 'won' : '' : '' }); }
        advance();
      }, changed ? 560 : 0);
    }
    return function (next) { queue.push(next); if (!busy) { advance(); } };
  }
  window.HogMauMauMotion = { connect: connect };
}());
