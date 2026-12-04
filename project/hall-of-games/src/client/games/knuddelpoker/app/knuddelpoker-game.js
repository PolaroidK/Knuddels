// Verbindet den Knuddelpoker-Transport mit Ansicht und Eingaben.
(function () {
  var sounds = window.HogGameSounds && HogGameSounds.create();
  function ready() { if (sounds && displayed && !renderer.isRolling()) { sounds.update({id:displayed.id,active:displayed.phase === 'active' || displayed.phase === 'round-result',myTurn:displayed.turn === 'you',deadline:displayed.turnDeadline,restored:displayed.restore}); } }
  var renderer = window.HogKnuddelpokerRenderer.create(), interactions = window.HogKnuddelpokerInteractions.create(renderer), displayed = null;
  function present(next) { if (renderer.isRolling()) { renderer.queue(next, interactions); return; } display(next); }
  function display(next) {
    var animate = !!displayed && next.rollToken !== displayed.rollToken && !!next.currentDice.length;
    displayed = next; interactions.setState(next); window.HogPlayerDiceColours.activate(next.turnColour);
    if (sounds) { sounds.pause(); }
    if (renderer.render(next, interactions, animate)) { window.HogDiceRoll.play(next.currentDice, function () {}, function () {}, { surface: document.getElementById('dice'), onSettled: finishRoll }); }
    ready();
  }
  function finishRoll() { var next = renderer.finishRoll(); while (next) { display(next.state); if (renderer.isRolling()) { return; } next = renderer.finishRoll(); } ready(); }
  window.HogKnuddelpokerTransport.onState(present);
  window.HogKnuddelpokerTransport.onError(function (error) { if (sounds && displayed && displayed.phase !== 'finished') { sounds.error(); } interactions.unlock(); renderer.showError(error.message || 'Das war gerade nicht möglich.'); });
  window.HogKnuddelpokerTransport.connect();
}());
