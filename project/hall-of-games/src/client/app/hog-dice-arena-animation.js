// Ablauf und DOM-Projektion eines zentral berechneten Arenawurfs.
(function () {
  'use strict';
  var assets = window.HogDiceArenaAssets, layout = window.HogDiceArenaLayout, tray = window.HogDiceArenaTray;
  var activeRun, clock;
  function warn(error) { if (window.console) { window.console.warn('HogDiceArena: ' + error); } }
  function notify(run, name, value) { try { if (run.options[name]) { run.options[name](value); } } catch (error) { warn(error); } }
  function complete(run) { if (run.completed) { return; } run.completed = true; notify(run, 'onDone', run.result); if (run.resolve) { run.resolve(run.result); } }
  function clear(run) {
    (run.dice || []).forEach(function (die) { die.model.destroy(); });
    if (run.layer && run.layer.parentNode) { run.layer.parentNode.removeChild(run.layer); }
    if (run.onResize) { window.removeEventListener('resize', run.onResize); window.removeEventListener('scroll', run.onResize, true); }
  }
  function finish() { var run = activeRun; activeRun = null; if (clock) { clock.stop(); } if (run) { clear(run); complete(run); } tray.clear(); }
  function place(model, size, x, y) {
    model.element.style.position = 'absolute'; model.element.style.left = (x - size * .59) + 'px'; model.element.style.top = (y - size * .86) + 'px';
  }
  function model(run, body) { return window.HogDice3D.create(run.layer, { size: body.size, color: body.colour, face: body.value }); }
  function paint(run) {
    run.motion.bodies.forEach(function (body, index) {
      var die = run.dice[index];
      if (die.size !== body.size) { die.model.destroy(); die.model = model(run, body); die.size = body.size; }
      place(die.model, body.size, body.x, body.y); die.model.setPose(body.rotation, body.z);
      die.model.element.setAttribute('data-hog-dice-colour', body.colour);
    });
  }
  function measure(run) {
    var box = layout.measure(run.options.board, run.options.area), old = run.box;
    if (box.width < 1 || box.height < 1) { run.layer.style.visibility = 'hidden'; return false; }
    run.layer.style.visibility = '';
    if (old && (old.width !== box.width || old.height !== box.height)) { run.motion.resize(box.width, box.height); }
    run.box = box;
    run.layer.style.left = box.left + 'px'; run.layer.style.top = box.top + 'px'; run.layer.style.width = box.width + 'px'; run.layer.style.height = box.height + 'px';
    return true;
  }
  function landed(run) {
    if (run.landed) { return; } run.landed = true; run.phase = 'hold'; run.phaseMs = 0;
    run.dice.forEach(function (die, index) {
      die.model.element.setAttribute('role', 'img'); die.model.element.setAttribute('aria-label', 'Würfel ' + (index + 1) + ': ' + die.model.getTopFace());
    });
    notify(run, 'onLand', run.result);
  }
  function collect(run) {
    var slots = layout.traySlots(run.options.tray), end = run.collectMs + (run.dice.length - 1) * run.collectStaggerMs;
    if (run.reduceMotion) { run.phaseMs = end; }
    run.dice.forEach(function (die, index) {
      var body = run.motion.bodies[index], slot = slots[index], t = layout.clamp((run.phaseMs - index * run.collectStaggerMs) / run.collectMs, 0, 1), eased = layout.easeInOut(t);
      if (die.size !== body.size) { die.model.destroy(); die.model = model(run, body); die.size = body.size; die.model.setPose(body.rotation, 0); }
      place(die.model, body.size, body.x + (slot.x - run.box.left - body.x) * eased, body.y + (slot.y - run.box.top - body.y) * eased);
    });
    if (run.phaseMs < end) { return; }
    activeRun = null; clock.stop(); clear(run); tray.show(run.options.tray, run.specs, false); complete(run);
  }
  function tick(now, elapsed) {
    var run = activeRun;
    if (!run || run.resting) { return false; }
    if (!measure(run)) { return true; }
    run.elapsed += elapsed; run.phaseMs += elapsed;
    if (run.phase === 'throw') {
      run.motion.advance(elapsed / 1000 * run.speed); paint(run);
      if (run.motion.resting() && (run.reduceMotion || run.elapsed >= run.rollMs + run.staggerMs)) { landed(run); }
    } else if (run.phase === 'hold') {
      paint(run);
      if (run.phaseMs >= run.holdMs) {
        if (run.collect) { run.phase = 'collect'; run.phaseMs = 0; run.layer.style.overflow = 'visible'; }
        else { run.resting = true; clock.stop(); complete(run); return activeRun !== run; }
      }
    } else { collect(run); }
    return !!activeRun && !activeRun.resting;
  }
  function start(run) {
    run.speed = Math.max(1, Math.min(6, Number(run.options.speed) || 1));
    run.staggerMs = run.options.staggerMs === undefined ? run.config.staggerMs : Math.max(0, Number(run.options.staggerMs) || 0);
    run.collectMs = run.options.collectMs === undefined ? run.config.collectMs : Math.max(1, Number(run.options.collectMs) || 1);
    run.collectStaggerMs = run.options.collectStaggerMs === undefined ? run.config.collectStaggerMs : Math.max(0, Number(run.options.collectStaggerMs) || 0);
    assets.configure(run.specs[0].set); run.layer = document.createElement('div'); run.layer.className = 'hog-dice-layer'; run.layer.style.overflow = 'hidden'; document.body.appendChild(run.layer);
    var box = layout.measure(run.options.board, run.options.area);
    run.motion = window.HogDiceArenaMotion.create(Math.max(1, box.width), Math.max(1, box.height), run.specs, {
      size: run.options.size, from: run.options.from, avoid: run.options.avoid, staggerMs: run.staggerMs,
      onContact: function (index, kind, strength) { var impact = run.hits[index] || 0; run.hits[index] = impact + 1; notify(run, 'onHit', { index: index, impact: impact, kind: kind, strength: Math.min(1, strength / 300) }); }
    });
    run.hits = []; run.dice = run.motion.bodies.map(function (body) { return { size: body.size, model: model(run, body) }; });
    run.rollMs = run.options.throwMs || run.config.throwMs; run.holdMs = run.options.holdMs === undefined ? run.config.holdMs : run.options.holdMs;
    run.elapsed = 0; run.phaseMs = 0; run.phase = 'throw'; run.collect = !!run.options.tray && run.options.collect !== false;
    if (run.options.tray) { tray.show(run.options.tray, run.specs, true); }
    if (run.reduceMotion) { run.motion.reduce(); }
    measure(run); paint(run);
    run.onResize = function () { if (activeRun === run && measure(run) && run.phase !== 'collect') { paint(run); } };
    window.addEventListener('resize', run.onResize); window.addEventListener('scroll', run.onResize, true);
    if (!clock) { clock = window.HogRuntimeActivity.animation(tick); } clock.start();
  }
  window.HogDiceArenaAnimation = { prepare: function (run) { activeRun = run; }, begin: function (run) { if (activeRun === run) { start(run); } }, finish: finish, isActive: function (run) { return activeRun === run; }, show: tray.show };
}());
