// Animiert die fertige 3D-Würfelszene. Geometrie, Licht und Assets liegen in eigenen Modulen.
(function (root) {
  'use strict';
  var math = root.HogDice3DMath, assets = root.HogDice3DAssets, scene = root.HogDice3DScene;
  if (!math || !assets || !scene) { return; }
  var mul = math.mul, rx = math.rx, ry = math.ry, rz = math.rz, mulberry32 = math.mulberry32;
  function restOrientation(value, yaw) { return mul(ry(yaw), scene.baseFor(value)); }
  // Die Ergebnisansicht bleibt bewusst in einer klaren Dreiviertel-Perspektive.
  // Eine sehr kleine, deterministische Abweichung verhindert nur eine sterile Reihung.
  function heroYaw(random) { return (34 + (random() - .5) * 6) * Math.PI / 180; }

  function create(container, options) {
    var opts = options || {}, size = opts.size || 96, duration = opts.duration || 1.55, model = scene.create(container, opts), rotation = rx(0), offsetX = 0, raf = 0, pending = null, destroyed = false;
    function render(height) { model.setTransform(rotation, offsetX); model.render(height); }
    function finish() { if (pending) { var active = pending; pending = null; active.resolve(model.topFace()); } }
    function cancel() { if (raf) { cancelAnimationFrame(raf); raf = 0; } finish(); }
    function setFace(value, seed) {
      cancel(); value = Math.max(1, Math.min(6, value | 0)); rotation = restOrientation(value, heroYaw(mulberry32(seed == null ? 7 : seed))); offsetX = 0; render(0);
    }
    function roll(result, rollOptions) {
      var o = rollOptions || {}, seed, random, time, finalRotation, spinX, spinY, spinZ, travel, phaseOne, phaseTwo, firstPeak, peaks, raw, total, segments, reduced;
      result = Math.max(1, Math.min(6, result | 0)); cancel();
      seed = o.seed == null ? ((root.HogClientRandom ? root.HogClientRandom.next() : 0.5) * 4294967296) >>> 0 : o.seed; random = mulberry32(seed); time = o.duration || duration; finalRotation = restOrientation(result, heroYaw(random));
      spinX = (2 + random() * 1.6) * 2 * Math.PI * (random() < 0.5 ? -1 : 1); spinY = (1.5 + random() * 1.6) * 2 * Math.PI * (random() < 0.5 ? -1 : 1); spinZ = (1 + random() * 1.4) * 2 * Math.PI * (random() < 0.5 ? -1 : 1);
      travel = size * (0.7 + random() * 0.7) * (random() < 0.5 ? -1 : 1); phaseOne = random() * 6.28; phaseTwo = random() * 6.28; firstPeak = size * (1.05 + random() * 0.4); peaks = [firstPeak, firstPeak * 0.26, firstPeak * 0.26 * 0.28];
      raw = peaks.map(Math.sqrt); total = raw[0] + raw[1] + raw[2]; segments = []; raw.forEach(function (part, index) { var segmentDuration = part / total * time, start = index ? segments[index - 1].t0 + segments[index - 1].duration : 0; segments.push({ t0: start, duration: segmentDuration, peak: peaks[index] }); });
      reduced = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches) || o.reduceMotion;
      if (reduced) {
        rotation = finalRotation; offsetX = 0; render(0); model.element.style.opacity = '0'; model.element.style.transition = 'opacity .2s'; raf = requestAnimationFrame(function () { model.element.style.opacity = '1'; raf = 0; });
        return new Promise(function (resolve) { pending = { resolve: resolve }; setTimeout(function () { model.element.style.transition = ''; finish(); }, 260); });
      }
      return new Promise(function (resolve) {
        var started = null, lastSegment = -1;
        pending = { resolve: resolve };
        function frame(now) {
          var elapsed, progress, index, segment, segmentProgress, height, decay, spin, wobble, ease;
          if (destroyed) { return; } if (started === null) { started = now; } elapsed = (now - started) / 1000;
          if (elapsed >= time) { rotation = finalRotation; offsetX = 0; render(0); raf = 0; if (opts.onBounce && lastSegment < 3) { opts.onBounce(3); } finish(); return; }
          progress = elapsed / time; for (index = 0; index < segments.length; index += 1) { if (elapsed < segments[index].t0 + segments[index].duration || index === segments.length - 1) { break; } }
          segment = segments[index]; segmentProgress = (elapsed - segment.t0) / segment.duration; height = 4 * segment.peak * segmentProgress * (1 - segmentProgress);
          if (index !== lastSegment) { if (index > 0 && opts.onBounce) { opts.onBounce(index); } lastSegment = index; }
          decay = Math.pow(1 - progress, 1.5); spin = mul(rx(spinX * decay), mul(ry(spinY * decay), rz(spinZ * decay))); wobble = mul(rx(0.13 * Math.pow(1 - progress, 2) * Math.sin(14 * progress + phaseOne)), rz(0.13 * Math.pow(1 - progress, 2) * Math.sin(11 * progress + phaseTwo)));
          rotation = mul(wobble, mul(finalRotation, spin)); ease = 1 - Math.pow(1 - Math.min(1, progress * 1.25), 3); offsetX = o.body ? 0 : travel * (1 - ease); render(o.body ? o.body.z : height); raf = requestAnimationFrame(frame);
        }
        raf = requestAnimationFrame(frame);
      });
    }
    function destroy() { destroyed = true; cancel(); if (model.element.parentNode) { model.element.parentNode.removeChild(model.element); } }
    // Fremdgesteuerte Körper verwenden dieselbe Szene, ohne eine zweite Wurfanimation zu starten.
    function setPose(nextRotation, height) { cancel(); rotation = nextRotation; offsetX = 0; render(Math.max(0, height || 0)); }
    assets.preload(opts.color || 'red'); setFace(opts.face || 1, opts.seed);
    return { roll: roll, setFace: setFace, setPose: setPose, setColor: model.setColor, destroy: destroy, getTopFace: model.topFace, element: model.element };
  }
  root.HogDice3D = { create: create, preload: assets.preload, colors: assets.colors, config: assets.configure, _internals: { FACES: scene.faces, mulberry32: mulberry32 } };
  if (typeof module !== 'undefined' && module.exports) { module.exports = root.HogDice3D; }
}(typeof window !== 'undefined' ? window : this));
