// Hält den sichtbaren Zugwechsel für genau eine Foulmeldung auf dem Spieltisch zurück.
(function () {
  function create(scene, callbacks) {
    var active = false, timer = null, shown = null, queued = null, queuedAt = 0, message = '';
    function stop() {
      if (timer) { window.clearTimeout(timer); timer = null; }
      active = false; queued = null; scene.hide(); scene.effects.classList.remove('hog-board-event');
    }
    function offer(state) {
      var event = state.feedback;
      if (active) { queued = state; queuedAt = Date.now(); return true; }
      if (!event || !event.id || event.id === shown) { return false; }
      shown = event.id; message = event.message; queued = state; queuedAt = Date.now(); active = true;
      scene.effects.classList.add('hog-board-event');
      scene.show({ title: 'Foul', detail: message.replace(/^Foul\s*[–—-]?\s*/i, ''), label: 'Spielereignis' });
      callbacks.changed();
      timer = window.setTimeout(function () {
        var next = queued;
        timer = null; stop();
        if (next) {
          next = Object.assign({}, next);
          if (next.speedballRemaining !== undefined) { next.speedballRemaining = Math.max(0, next.speedballRemaining - (Date.now() - queuedAt)); }
          if (next.notice === message) { next.notice = ''; } callbacks.apply(next);
        }
        callbacks.released();
      }, Math.max(600, Math.min(2200, Number(event.milliseconds) || 1800)));
      return true;
    }
    return { offer: offer, isActive: function () { return active; }, stop: stop };
  }
  window.HogPoolFeedback = { create: create };
}());
