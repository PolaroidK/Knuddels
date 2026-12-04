// Ergebnisleiste und Lebensdauer ihrer gemeinsamen 3D-Modelle.
(function () {
  'use strict';
  var assets = window.HogDiceArenaAssets, active;
  function dispose(tray) {
    (tray && tray._hogDiceTrayModels || []).forEach(function (model) { model.destroy(); });
    if (tray) { tray._hogDiceTrayModels = []; }
  }
  function clear() { if (active) { dispose(active); active.textContent = ''; active.removeAttribute('data-count'); active = null; } }
  function show(tray, specs, pending) {
    dispose(tray); active = tray; tray.classList.add('hog-dice-tray'); tray.setAttribute('data-count', String(specs.length)); tray.textContent = '';
    specs.forEach(function (spec, index) {
      var slot = document.createElement('span');
      slot.className = 'hog-dice-tray__slot' + (pending ? ' is-pending' : ''); slot.setAttribute('role', 'img');
      slot.setAttribute('aria-label', pending ? 'Würfel ' + (index + 1) + ' wird geworfen' : 'Würfel ' + (index + 1) + ': ' + spec.value); tray.appendChild(slot);
    });
    if (pending || !specs.length) { return; }
    var box = tray.getBoundingClientRect(), width = box.width / specs.length, height = box.height || width;
    var size = Math.max(1, Math.min(72, Math.round(Math.min(width / 1.24, height / 1.48) * .92)));
    assets.configure(specs[0].set);
    tray._hogDiceTrayModels = specs.map(function (spec, index) { return window.HogDice3D.create(tray.children[index], { size: size, color: spec.colour, face: spec.value }); });
  }
  window.HogDiceArenaTray = { show: show, clear: clear };
}());
