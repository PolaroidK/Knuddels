// Steuert die gemeinsame 3D-Wurfsequenz und hält die Spiel-spezifischen Würfelsets getrennt.
(function () {
  var runId = 0, activeModels = [], restModels = [], restState = null, restObserver = null, settleMs = 360;
  if (window.HogSound) { window.HogSound.preload(['dice-roll']); }
  function colors() {
    var value = document.body && document.body.getAttribute('data-hog-dice-colors');
    return value ? value.split(',') : ['white'];
  }
  function assetSet() { return document.body && document.body.getAttribute('data-hog-dice-set') === 'player' ? 'player' : 'classic'; }
  window.HogDiceAssetPath = function (config, colour, face) {
    var shared = config.sharedColors && config.sharedColors[colour], source = shared || config;
    return source.basePath + source.prefix + colour + '-' + face + (config.ext || '.png');
  };
  function colorOf(die, allowed) {
    var match = die.className && die.className.match(/\b(red|blue|green|yellow|white|pink|turquoise|orange|purple)\b/), color = match ? match[1] : allowed[0] || 'white';
    return allowed.indexOf(color) >= 0 ? color : allowed[0] || 'white';
  }
  function seedFor(values, index) {
    var seed = 2166136261, i, value;
    for (i = 0; i < values.length; i += 1) { value = values[i] + i * 17; seed = Math.imul(seed ^ value, 16777619); }
    return (seed + index * 1013904223) >>> 0;
  }
  function sourceIndex(die, fallback) {
    var value = die.getAttribute && die.getAttribute('data-dice-index'), index = parseInt(value, 10);
    return isNaN(index) ? fallback : index;
  }
  function faceFor(die, fallback, values) {
    var fixed = die.getAttribute && parseInt(die.getAttribute('data-dice-value'), 10);
    return fixed >= 1 && fixed <= 6 ? fixed : values[sourceIndex(die, fallback)] || 1;
  }
  function clearModels() {
    activeModels.forEach(function (entry) {
      entry.model.destroy(); entry.die.style.display = ''; entry.die.style.opacity = '';
      entry.die.style.transform = ''; entry.die.style.transition = '';
    });
    activeModels = [];
  }
  function clearRestModels() {
    var restored = [];
    HogDiceResultMotion.unwatch();
    if (restObserver) { restObserver.disconnect(); restObserver = null; }
    restState = null;
    restModels.forEach(function (entry) {
      entry.model.destroy(); entry.die.style.opacity = ''; entry.die.style.transition = ''; entry.die.style.pointerEvents = '';
      if (restored.indexOf(entry.host) < 0) { entry.host.style.position = entry.position; restored.push(entry.host); }
    });
    restModels = [];
  }
  function resultHosts() {
    var result = [];
    Array.prototype.forEach.call(document.querySelectorAll('.die, .cross-die'), function (die) {
      if (result.indexOf(die.parentNode) < 0) { result.push(die.parentNode); }
    });
    return result;
  }
  function landingPositions() {
    var result = {};
    activeModels.forEach(function (entry, index) {
      if (entry.model.element.getBoundingClientRect) { result[sourceIndex(entry.die, index)] = entry.model.element.getBoundingClientRect(); }
    });
    return result;
  }
  function mountRestDice(values, allowed, list, landings, restOnly) {
    var previousCount = restModels.length;
    list.forEach(function (host) {
      var dice = host.querySelectorAll && host.querySelectorAll('.die, .cross-die'), position, index;
      if (host.isConnected === false || !dice || !dice.length) { return; }
      position = host.style.position;
      host.style.position = 'relative';
      for (index = 0; index < dice.length; index += 1) {
        var die = dice[index], source = sourceIndex(die, index), face = faceFor(die, index, values), size = Math.max(34, Math.round(dieSize(die, dice.length) * 0.74)), model, entry, placement;
        if ((restOnly && /\brolling\b/.test(die.className)) || restModels.some(function (item) { return item.die === die && item.model.element.isConnected !== false; })) { continue; }
        die.style.opacity = '0'; die.style.transition = 'opacity .12s ease-out';
        model = window.HogDice3D.create(host, { color:colorOf(die, allowed), size:size, face:face, seed:seedFor(values, source) });
        entry = { model:model, die:die, host:host, position:position, size:size }; placement = HogDiceResultMotion.align(entry);
        placement.face = face; placement.landing = landings && landings[source]; HogDiceResultMotion.place(model, die, placement);
        restModels.push(entry);
      }
    });
    if (restModels.length !== previousCount) { HogDiceResultMotion.watch(restModels, refreshRestLayout); }
  }
  function refreshRestLayout() {
    if (activeModels.length) { restModels.forEach(HogDiceResultMotion.align); }
    else if (restState) { show(restState.values); }
  }
  function observeRestDice() {
    var doc = window.document || (typeof document !== 'undefined' ? document : null), target = doc && doc.body, NodeType = window.Node;
    if (!restState || !window.MutationObserver || !NodeType || !target || !(target instanceof NodeType)) { return; }
    restObserver = new window.MutationObserver(function () {
      if (restState) { mountRestDice(restState.values, restState.allowed, resultHosts()); }
    });
    try { restObserver.observe(target, { childList:true, subtree:true }); }
    catch (error) { restObserver.disconnect(); restObserver = null; }
  }
  function show(values) {
    var allowed = colors();
    if (!window.HogDice3D || typeof document === 'undefined') { return; }
    clearRestModels();
    window.HogDice3D.config(window.HogDice3DAssets.setConfig(assetSet()));
    window.HogDice3D.preload(allowed);
    restState = { values:values || [], allowed:allowed };
    mountRestDice(restState.values, allowed, resultHosts());
    observeRestDice();
  }
  function handoffToResult(current, values, allowed, render, done, options) {
    var landings = landingPositions();
    clearModels(); render(values, false); done();
    if (current === runId) {
      restState = { values:values, allowed:allowed };
      mountRestDice(values, allowed, resultHosts(), landings); observeRestDice();
      if (options && options.onSettled) { HogDiceResultMotion.ready(options.onSettled, function () { return current === runId; }); }
    }
  }
  function dieSize(die, count) {
    if (window.HogDiceThrowPhysics) { return HogDiceThrowPhysics.size(die, count); }
    var natural = Math.max(42, Math.round((die.getBoundingClientRect ? die.getBoundingClientRect().width : die.offsetWidth) || 58));
    var parent = die.parentNode, width = parent && parent.clientWidth, gap = 6, slot;
    if (!width) { return natural; }
    if (window.getComputedStyle) { gap = parseFloat(window.getComputedStyle(parent).gap) || gap; }
    slot = Math.floor((width - gap * Math.max(0, count - 1)) / count / 1.38);
    return Math.max(34, Math.min(natural, slot));
  }
  function play(values, render, done, options) {
    var current = runId += 1, allowed = colors(), dice, models, physics, surface = options && options.surface;
    if (!window.HogDice3D || typeof document === 'undefined') { render(values, false); done(); if (options && options.onSettled) { options.onSettled(); } return; }
    clearRestModels();
    clearModels();
    window.HogDice3D.config(window.HogDice3DAssets.setConfig(assetSet()));
    window.HogDice3D.preload(allowed);
    render(values, true);
    mountRestDice(values, allowed, resultHosts(), null, true);
    if (surface && window.HogDiceThrowPhysics) { physics = HogDiceThrowPhysics.prepare(surface, seedFor(values, 0)); }
    dice = document.querySelectorAll('.die.rolling, .cross-die.rolling'); models = activeModels;
    if (dice.length && window.HogSound) { window.HogSound.play('dice-roll'); }
    if (physics) { HogDiceThrowPhysics.animate(physics, models, function () { return current === runId && activeModels === models; }, surface); }
    Promise.all(Array.prototype.map.call(dice, function (die, index) {
      var source = sourceIndex(die, index), face = faceFor(die, index, values), size = physics ? physics.bodies[index].size : dieSize(die, dice.length), model;
      die.style.display = 'none';
      model = window.HogDice3D.create(die.parentNode, { color:colorOf(die, allowed), size:size, face:face, duration:1.35 });
      models.push({ model:model, die:die, host:die.parentNode, size:size });
      if (physics) { model.element.style.position = 'absolute'; }
      return model.roll(face, { seed:seedFor(values, source), body:physics && physics.bodies[index] });
    })).then(function () {
      if (current !== runId) { return; }
      setTimeout(function () {
        if (current !== runId) { return; }
        handoffToResult(current, values, allowed, render, done, options);
      }, settleMs);
    });
  }
  if (window.addEventListener) { window.addEventListener('resize', refreshRestLayout); }
  window.HogDiceRoll = { play:play, show:show };
}());
