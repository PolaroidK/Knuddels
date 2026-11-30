// Übersetzt Zeigereingaben in Ziele und Kraftladen.
(function () {
  function create(root, actions) {
    var charging = false, pointerId = null, frame;
    function stop() { charging = false; pointerId = null; if (frame) { cancelAnimationFrame(frame); frame = null; } }
    function charge(start) { function tick(now) { if (!charging) { return; } actions.setPower(Math.min(100, (now - start) / 14)); frame = requestAnimationFrame(tick); } frame = requestAnimationFrame(tick); }
    function beginTouchCharge(event) {
      if (!actions.canCharge() || charging) { return; }
      event.preventDefault(); charging = true; pointerId = event.pointerId; actions.setPower(0);
      if (event.currentTarget.setPointerCapture) { event.currentTarget.setPointerCapture(pointerId); }
      charge(performance.now());
    }
    function finishTouchCharge(event, release) {
      if (!charging || event.pointerId !== pointerId) { return; }
      stop(); if (release) { actions.shoot(); } else { actions.setPower(0); }
    }
    root.addEventListener('pointerdown', function (event) {
      if (event.pointerType === 'touch') {
        if (actions.canAim()) { actions.aim(actions.point(event)); }
        return;
      }
      if (event.button === 0 && actions.canAim()) { actions.aim(actions.point(event)); return; }
      if (event.button !== 2 || !actions.canCharge()) { return; }
      event.preventDefault(); charging = true; pointerId = event.pointerId; root.setPointerCapture(pointerId); charge(performance.now());
    });
    root.addEventListener('pointerup', function (event) { if (!charging || event.pointerId !== pointerId) { return; } stop(); actions.shoot(); });
    root.addEventListener('pointercancel', function (event) { finishTouchCharge(event, false); }); root.addEventListener('contextmenu', function (event) { event.preventDefault(); });
    if (actions.touchButton) {
      actions.touchButton.addEventListener('pointerdown', beginTouchCharge);
      actions.touchButton.addEventListener('pointerup', function (event) { finishTouchCharge(event, true); });
      actions.touchButton.addEventListener('pointercancel', function (event) { finishTouchCharge(event, false); });
    }
    return { reset: function () { actions.setPower(0); stop(); } };
  }
  window.HogPoolTableControls = { create: create };
}());
