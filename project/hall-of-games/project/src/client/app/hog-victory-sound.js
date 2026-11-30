(function () {
  var preference = null, active = [];
  if (window.HogClientTransport) { HogClientTransport.listen('hog:sound:settings', function (data) {
    if (!data || typeof data.enabled !== 'boolean') { return; }
    preference = data.enabled;
    if (!preference) { active.slice().forEach(function (entry) { entry.close(); }); }
  }); }
  function play(options) {
    var Audio = window.AudioContext || window.webkitAudioContext, audio;
    if (!options || !(preference === null ? options.sound : preference) || window.HogSound && !HogSound.enabled() || !Audio) { return null; }
    function tone(frequency, at, length, volume, type) {
      var oscillator = audio.createOscillator(), gain = audio.createGain(), time = audio.currentTime + at;
      oscillator.type = type || 'triangle'; oscillator.frequency.setValueAtTime(frequency, time);
      gain.gain.setValueAtTime(.0001, time); gain.gain.exponentialRampToValueAtTime(volume, time + .02); gain.gain.exponentialRampToValueAtTime(.0001, time + length);
      oscillator.connect(gain); gain.connect(audio.destination); oscillator.start(time); oscillator.stop(time + length + .03);
    }
    try {
      audio = new Audio(); [523, 659, 784, 1047].forEach(function (note, index) { tone(note, index * .11, .32, .12); });
      [784, 1047, 1319].forEach(function (note) { tone(note, .55, .7, .07, 'sine'); });
      var closed = false, handle = { close: function () {
        var result;
        if (closed) { return; } closed = true; active = active.filter(function (entry) { return entry !== handle; });
        try { result = audio.close(); if (result && result.catch) { result.catch(function () {}); } } catch (ignore) {}
      } };
      active.push(handle); return handle;
    } catch (ignore) { return null; }
  }
  window.HogVictorySound = { play: play };
}());
