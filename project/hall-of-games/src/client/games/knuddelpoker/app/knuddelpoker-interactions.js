// Kapselt die Eingaben und die vorläufige Würfelauswahl der Spielansicht.
(function () {
  function element(id) { return document.getElementById(id); }
  function create(renderer) {
    var state = null, held = [], pending = false;
    function activeTurn() { return state && state.phase === 'active' && state.turn === 'you'; }
    function toggle(index) {
      var at;
      if (!activeTurn() || !state.rolls || pending || renderer.isRolling() || index < 0 || index >= state.currentDice.length || index !== Math.floor(index)) { return; }
      at = held.indexOf(index); if (at < 0) { held.push(index); } else { held.splice(at, 1); }
      renderer.updateHeld(held);
    }
    function dispatch(send) { pending = true; renderer.setPending(true); if (send() === false) { pending = false; renderer.setPending(false); renderer.showError('Aktion konnte nicht übertragen werden.'); return false; } return true; }
    element('roll').addEventListener('click', function () { if (!activeTurn() || state.rolls >= 3 || pending || renderer.isRolling()) { return; } dispatch(function () { return window.HogKnuddelpokerTransport.roll(held.slice()); }); });
    element('bank').addEventListener('click', function () { if (!activeTurn() || !state.canBank || pending || renderer.isRolling()) { return; } dispatch(function () { return window.HogKnuddelpokerTransport.bank(); }); });
    element('next-round').addEventListener('click', function () { if (!state || state.phase !== 'round-result' || state.turn !== 'you' || pending || renderer.isRolling()) { return; } dispatch(function () { return window.HogKnuddelpokerTransport.nextRound(); }); });
    var confirmation = window.HogResignConfirmation.attach(element('resign'), function () { if (!state || state.phase === 'finished' || pending || renderer.isRolling()) { return; } dispatch(function () { return window.HogKnuddelpokerTransport.resign(); }); });
    element('replay').addEventListener('click', function () { if (!state || state.phase !== 'finished' || pending || renderer.isRolling()) { return; } dispatch(function () { return window.HogKnuddelpokerTransport.replay(); }); });
    return {
      setState: function (next) { state = next; held = (next.currentHeld || []).slice(); pending = false; renderer.setPending(false); },
      selected: function () { return held.slice(); }, toggle: toggle,
      unlock: function () { pending = false; renderer.setPending(false); confirmation.reset(); }
    };
  }
  window.HogKnuddelpokerInteractions = { create: create };
}());
