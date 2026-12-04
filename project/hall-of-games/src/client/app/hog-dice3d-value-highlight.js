// Hebt die oben liegenden Wertungsaugen eines ruhenden 3D-Würfels dezent hervor.
(function (root) {
  'use strict';

  var FACE_ORDER = [2, 5, 3, 4, 1, 6];
  var PIPS = {
    1:[[50, 50]], 2:[[28, 28], [72, 72]], 3:[[28, 28], [50, 50], [72, 72]],
    4:[[28, 28], [72, 28], [28, 72], [72, 72]],
    5:[[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
    6:[[28, 25], [72, 25], [28, 50], [72, 50], [28, 75], [72, 75]]
  };

  function remove(model) {
    var old = model && model.element && model.element.querySelector && model.element.querySelector('.hog-dice-value-highlight');
    if (old && old.parentNode) { old.parentNode.removeChild(old); }
  }
  function mark(model, face) {
    var images, index, surface, glow;
    remove(model);
    if (!model || !model.element || !model.element.querySelectorAll) { return; }
    index = FACE_ORDER.indexOf(face);
    images = model.element.querySelectorAll('img');
    surface = index < 0 || !images[index] ? null : images[index].parentNode;
    if (!surface || !PIPS[face]) { return; }
    glow = document.createElement('div');
    glow.className = 'hog-dice-value-highlight';
    glow.style.cssText = 'position:absolute;inset:0;box-sizing:border-box;pointer-events:none;mix-blend-mode:screen;opacity:.86;' +
      'border:1px solid rgba(255,224,111,.7);background:radial-gradient(ellipse,transparent 42%,rgba(255,194,54,.2) 100%);' +
      'box-shadow:inset 0 0 12px rgba(255,210,75,.42),0 0 8px rgba(255,188,45,.5);';
    PIPS[face].forEach(function (point) {
      var pip = document.createElement('i');
      pip.style.cssText = 'position:absolute;left:' + point[0] + '%;top:' + point[1] + '%;width:17%;aspect-ratio:1;border-radius:50%;' +
        'transform:translate(-50%,-50%);background:radial-gradient(circle,rgba(255,255,239,.98) 0 17%,rgba(255,224,104,.94) 30%,rgba(255,177,31,.52) 56%,transparent 78%);' +
        'box-shadow:0 0 5px rgba(255,239,160,1),0 0 12px rgba(255,183,43,.88);';
      glow.appendChild(pip);
    });
    surface.appendChild(glow);
    if (glow.animate) { glow.animate([{ opacity:.72 }, { opacity:1 }, { opacity:.82 }], { duration:1450, iterations:Infinity, easing:'ease-in-out' }); }
  }
  root.HogDice3DValueHighlight = { mark:mark, remove:remove };
}(typeof window !== 'undefined' ? window : this));
