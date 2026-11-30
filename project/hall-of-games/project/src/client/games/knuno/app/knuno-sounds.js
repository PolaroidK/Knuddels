// Übersetzt bestätigte Knuno-Kartenbewegungen und Spielphasen in die gemeinsamen Töne.
(function () {
  function create() {
    var life = window.HogGameSounds && HogGameSounds.create({ startSound: 'card-shuffle' });
    function update(state, busy) {
      if (!busy && life) { life.update({ id: state.id, active: state.phase === 'active', myTurn: state.turn === 'you', deadline: state.turnDeadline, restored: state.restore }); }
    }
    function transition(before, next) {
      if (life) { life.pause(); }
      var same = before && before.id === next.id && !next.restore, sound = window.HogSound;
      return {
        draw: same && sound && (next.player.count > before.player.count || next.opponent.count > before.opponent.count) ? sound.cue('card-draw') : null,
        place: same && sound && before.top.id !== next.top.id ? sound.cue('card-play') : null
      };
    }
    return { update: update, transition: transition, error: function (state) { if (life && state && state.phase === 'active') { life.error(); } } };
  }
  window.HogKnunoSounds = { create: create };
}());
