// Öffentlicher Arena-Vertrag; Bewegungswerte ändern niemals das Serverergebnis.
(function () {
  'use strict';

  var assets = window.HogDiceArenaAssets, animation = window.HogDiceArenaAnimation, serial = 0;
  var config = { respectReducedMotion: true, throwMs: 1404, staggerMs: 150, holdMs: 650, collectMs: 483, collectStaggerMs: 70 };
  if (!assets || !animation) { throw new Error('HogDiceArena benötigt seine vorher geladenen Teilmodule.'); }
  function roll(options) {
    var settings = options || {}, specs, run, promise;
    animation.finish(); specs = assets.makeSpecs(settings);
    run = { id: ++serial, options: settings, specs: specs, config: config, completed: false, resting: false, landed: false };
    run.result = { values: specs.map(function (spec) { return spec.value; }), sum: specs.reduce(function (sum, spec) { return sum + spec.value; }, 0), count: specs.length };
    if (window.Promise) { promise = new Promise(function (resolve) { run.resolve = resolve; }); }
    run.reduceMotion = !!(config.respectReducedMotion && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); animation.prepare(run);
    if (!settings.board || !specs.length) { setTimeout(function () { if (animation.isActive(run)) { animation.finish(); } }, 0); return promise; }
    if (settings.sound !== false && window.HogSound) { window.HogSound.preload(['dice-roll']); }
    assets.preload(specs[0].set, specs.map(function (spec) { return spec.colour; })); setTimeout(function () { if (animation.isActive(run)) { if (settings.sound !== false && window.HogSound) { window.HogSound.play('dice-roll'); } animation.begin(run); } }, 0);
    return promise;
  }
  function show(tray, values, options) {
    var settings = options || {}, specs;
    animation.finish(); if (!tray) { return; }
    specs = assets.makeSpecs({ values: values, colours: settings.colours !== undefined ? settings.colours : settings.colour, set: settings.set });
    if (!specs.length) { tray.textContent = ''; return; }
    assets.configure(specs[0].set); assets.preload(specs[0].set, specs.map(function (spec) { return spec.colour; })); animation.show(tray, specs, false);
  }
  function estimate(count, options) { var settings = options || {}, dice = Math.max(0, Number(count) || 0), duration = config.throwMs + config.staggerMs + config.holdMs; return settings.collect ? duration + Math.max(0, dice - 1) * config.collectStaggerMs + config.collectMs : duration; }
  function preload(set, colours) { var selected = assets.setName(set); assets.preload(selected, colours === undefined ? assets.SETS[selected].colours : colours); }
  window.HogDiceArena = { roll: roll, show: show, finish: animation.finish, clear: animation.finish, preload: preload, estimate: estimate, config: config, sets: assets.SETS, registerSet: assets.registerSet };
}());
