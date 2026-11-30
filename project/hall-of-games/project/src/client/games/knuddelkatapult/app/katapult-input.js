// Direkte Schleuderbedienung mit Maus/Touch; dieselbe Auswahl ist per Tastatur erreichbar.
(function () {
  function create(scene, allowed, launch) {
    var bird = document.getElementById('aim-bird'), pointer = null, moved = false, method = null;
    var values = { angle: 22, power: 0 };
    function cancel() {
      var captured = pointer; pointer = null; moved = false; values.power = 0; method = null;
      bird.classList.remove('is-pulling');
      if (captured !== null && bird.hasPointerCapture(captured)) { bird.releasePointerCapture(captured); }
    }
    bird.addEventListener('pointerdown', function (event) {
      if (!allowed() || pointer !== null || event.button !== 0) { return; }
      event.preventDefault(); bird.focus({ preventScroll: true });
      pointer = event.pointerId; moved = false; values.power = 0; method = 'pointer';
      bird.setPointerCapture(pointer); bird.classList.add('is-pulling');
    });
    bird.addEventListener('pointermove', function (event) {
      if (pointer !== event.pointerId || !allowed()) { return; }
      var point = scene.coordinates(event), dx = HogKatapultBodies.sling.x - point.x;
      var dy = Math.max(0, point.y - HogKatapultBodies.sling.y), distance = Math.hypot(dx, dy);
      if (dx <= 0 || distance < 8) { values.power = 0; moved = false; return; }
      moved = true;
      values.angle = Math.max(5, Math.min(70, Math.atan2(dy, dx) * 180 / Math.PI));
      values.power = Math.min(100, distance / 0.88);
    });
    bird.addEventListener('pointerup', function (event) {
      if (pointer !== event.pointerId) { return; }
      var fire = moved && allowed() && values.power >= 15;
      var angle = values.angle, power = values.power;
      cancel();
      if (fire) { launch(angle, power); }
    });
    bird.addEventListener('pointercancel', function (event) { if (pointer === event.pointerId) { cancel(); } });
    bird.addEventListener('lostpointercapture', function (event) { if (pointer === event.pointerId) { cancel(); } });
    bird.addEventListener('keydown', function (event) {
      if (!allowed()) { return; }
      if (event.key === 'Escape') { event.preventDefault(); cancel(); return; }
      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        if (!event.repeat && values.power >= 15) { var angle = values.angle, power = values.power; cancel(); launch(angle, power); }
        return;
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].indexOf(event.key) === -1) { return; }
      event.preventDefault(); method = 'keyboard';
      if (values.power < 15) { values.power = 85; }
      var step = event.shiftKey ? 5 : 1;
      if (event.key === 'ArrowUp') { values.angle += step; }
      if (event.key === 'ArrowDown') { values.angle -= step; }
      if (event.key === 'ArrowLeft') { values.power += step; }
      if (event.key === 'ArrowRight') { values.power -= step; }
      values.angle = Math.max(5, Math.min(70, values.angle)); values.power = Math.max(15, Math.min(100, values.power));
    });
    window.addEventListener('resize', cancel); window.addEventListener('blur', cancel);
    window.addEventListener('hog:landscape-change', cancel);
    return { values: values, dragging: function () { return pointer !== null; }, method: function () { return method; },
      cancel: cancel, focus: function () { bird.focus({ preventScroll: true }); },
      lock: function (locked) { bird.disabled = locked; if (locked && pointer !== null) { cancel(); } }
    };
  }
  window.HogKatapultInput = { create: create };
}());
