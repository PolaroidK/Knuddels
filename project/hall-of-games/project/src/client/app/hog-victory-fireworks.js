(function () {
  var active = false;
  function play(options) {
    var overlay, particles, timeline, audio, elapsed = 0, loop;
    if (active || !window.HogVictoryOverlay || !window.HogVictoryParticles || !window.HogVictoryTimeline) { return; }
    active = true; overlay = HogVictoryOverlay.create(options && options.reason, options); particles = HogVictoryParticles.create(overlay);
    timeline = HogVictoryTimeline.create(overlay.size().width, overlay.size().height);
    audio = window.HogVictorySound && HogVictorySound.play(options);
    function event(entry) { if (entry.type === 'cannon') { particles.cannon(entry.side); } else if (entry.type === 'rocket') { particles.launch(entry.kind); } else { particles.rain(entry.count); } }
    function finish() { if (loop) { loop.stop(); } overlay.destroy(); if (audio) { audio.close(); } active = false; }
    function frame(now, delta) {
      var dt = Math.min(2, delta / 16.67 || 1);
      elapsed += delta / 1000; timeline.emit(elapsed, event); overlay.showTitle(elapsed); particles.draw(dt);
      if (elapsed < 7 || particles.busy()) { return true; }
      finish(); return false;
    }
    loop = window.HogRuntimeActivity ? HogRuntimeActivity.animation(frame) : { start:function () { requestAnimationFrame(function tick(now) { if (frame(now, 16.67)) { requestAnimationFrame(tick); } }); }, stop:function () {} };
    loop.start();
  }
  window.HogVictoryFireworks = { play: play };
}());
