// Baut ausschließlich die 3D-Szene des gemeinsamen Würfels; die Wurfbewegung liegt im Animator.
(function (root) {
  'use strict';
  var math = root.HogDice3DMath, assets = root.HogDice3DAssets;
  if (!math || !assets) { return; }
  var rx = math.rx, apply = math.apply, matrix3d = math.matrix3d;
  var FACES = [
    { v: 2, n: [0, 0, 1], t: '', base: rx(Math.PI / 2) }, { v: 5, n: [0, 0, -1], t: 'rotateY(180deg)', base: rx(-Math.PI / 2) },
    { v: 3, n: [1, 0, 0], t: 'rotateY(90deg)', base: math.rz(-Math.PI / 2) }, { v: 4, n: [-1, 0, 0], t: 'rotateY(-90deg)', base: math.rz(Math.PI / 2) },
    { v: 1, n: [0, -1, 0], t: 'rotateX(90deg)', base: rx(0) }, { v: 6, n: [0, 1, 0], t: 'rotateX(-90deg)', base: rx(Math.PI) }
  ];
  var LIGHT = (function () { var l = [-0.35, -0.8, 0.5], n = Math.sqrt(l[0] * l[0] + l[1] * l[1] + l[2] * l[2]); return [l[0] / n, l[1] / n, l[2] / n]; }());
  var MATERIALS = {
    red:'linear-gradient(145deg,#ff7380,#a41024 46%,#49050d)', blue:'linear-gradient(145deg,#78c9ff,#145caa 46%,#062955)',
    green:'linear-gradient(145deg,#92ed98,#218449 46%,#093b20)', yellow:'linear-gradient(145deg,#fff0a0,#bd8515 46%,#594008)',
    white:'linear-gradient(145deg,#fff,#cbd4dc 46%,#697681)', pink:'linear-gradient(145deg,#ffacde,#bb367f 46%,#571234)',
    turquoise:'linear-gradient(145deg,#91f4ef,#159c9f 46%,#075054)', orange:'linear-gradient(145deg,#ffc17f,#ce5e16 46%,#612606)', purple:'linear-gradient(145deg,#d3a2ff,#6938a1 46%,#30154e)'
  };
  // Eine etwas erhöhte Kamera lässt die gewürfelte Oberseite sofort lesen,
  // ohne die zwei sichtbaren Seitenflächen zu verlieren.
  var TILT = 40 * Math.PI / 180;

  function create(container, options) {
    var opts = options || {}, size = opts.size || 96, color = assets.colors.indexOf(opts.color) >= 0 ? opts.color : 'red', half = size / 2;
    var width = Math.round(size * 1.18), height = Math.round(size * 1.45), originY = Math.round(size * 0.86), shadowWidth = Math.round(size * 1.25);
    var element = document.createElement('div'), camera = document.createElement('div'), shadow = document.createElement('div'), cube = document.createElement('div'), faceImages = {}, solids = {}, shades = {};
    var rotation = rx(0), offsetX = 0;
    element.className = 'hog-dice3d';
    element.style.cssText = 'position:relative;display:inline-block;width:' + width + 'px;height:' + height + 'px;perspective:' + Math.round(size * 9) + 'px;perspective-origin:50% ' + originY + 'px;pointer-events:none;user-select:none;-webkit-user-select:none;';
    camera.style.cssText = 'position:absolute;left:' + (width / 2) + 'px;top:' + originY + 'px;width:0;height:0;transform-style:preserve-3d;transform:rotateX(' + (-TILT) + 'rad);';
    shadow.style.cssText = 'position:absolute;left:' + (-shadowWidth / 2) + 'px;top:' + (-shadowWidth / 2) + 'px;width:' + shadowWidth + 'px;height:' + shadowWidth + 'px;border-radius:50%;background:radial-gradient(ellipse at 48% 48%,rgba(0,0,0,.62),rgba(0,0,0,.34) 46%,rgba(0,0,0,.1) 67%,rgba(0,0,0,0) 78%);transform:translateY(' + (half + 1) + 'px) rotateX(90deg);';
    cube.style.cssText = 'position:absolute;left:' + (-half) + 'px;top:' + (-half) + 'px;width:' + size + 'px;height:' + size + 'px;transform-style:preserve-3d;will-change:transform;';
    FACES.forEach(function (face) {
      var faceElement = document.createElement('div'), solid = document.createElement('div'), image = document.createElement('img'), shade = document.createElement('div');
      faceElement.style.cssText = 'position:absolute;left:0;top:0;width:' + size + 'px;height:' + size + 'px;backface-visibility:hidden;-webkit-backface-visibility:hidden;transform:' + face.t + ' translateZ(' + (half - 0.5) + 'px);';
      solid.style.cssText = 'position:absolute;left:1px;top:1px;right:1px;bottom:1px;border-radius:12%;background:linear-gradient(145deg,#fff1b0,#b78625 45%,#54340a);box-shadow:inset 0 1px 1px #fff9,inset 0 -2px 4px #241303;'; image.draggable = false; image.alt = ''; image.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;display:block;filter:drop-shadow(0 1px 1px rgba(0,0,0,.22));';
      shade.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;border-radius:12%;background:#000;opacity:0;';
      faceElement.appendChild(solid); faceElement.appendChild(image); faceElement.appendChild(shade); cube.appendChild(faceElement); faceImages[face.v] = image; solids[face.v] = solid; shades[face.v] = shade;
    });
    camera.appendChild(shadow); camera.appendChild(cube); element.appendChild(camera); container.appendChild(element);

    function setImages() { var material = MATERIALS[color] || MATERIALS.red; FACES.forEach(function (face) { solids[face.v].style.background = material; faceImages[face.v].src = assets.url(color, face.v); }); }
    function render(heightPx) {
      cube.style.transform = matrix3d(rotation, offsetX, -heightPx, 0);
      var factor = 1 / (1 + heightPx / (size * 0.9));
      shadow.style.transform = 'translate3d(' + offsetX + 'px,' + (half + 1) + 'px,0) rotateX(90deg) scale(' + (0.5 + 0.5 * factor).toFixed(3) + ')'; shadow.style.opacity = (0.18 + 0.58 * factor).toFixed(3);
      FACES.forEach(function (face) { var normal = apply(rotation, face.n), brightness = normal[0] * LIGHT[0] + normal[1] * LIGHT[1] + normal[2] * LIGHT[2], tone = (brightness + 1) / 2; shades[face.v].style.opacity = (0.5 * Math.pow(1 - tone, 1.25)).toFixed(3); });
    }
    function topFace() { var best = 1, top = 9; FACES.forEach(function (face) { var normal = apply(rotation, face.n); if (normal[1] < top) { top = normal[1]; best = face.v; } }); return best; }
    function setTransform(nextRotation, nextOffsetX) { rotation = nextRotation; offsetX = nextOffsetX; }
    function setColor(nextColor) { if (assets.colors.indexOf(nextColor) < 0) { return; } color = nextColor; setImages(); }
    setImages();
    return { element: element, render: render, topFace: topFace, setTransform: setTransform, setColor: setColor };
  }
  function baseFor(value) { for (var i = 0; i < FACES.length; i += 1) { if (FACES[i].v === value) { return FACES[i].base; } } return rx(0); }
  root.HogDice3DScene = { create: create, baseFor: baseFor, faces: FACES };
}(typeof window !== 'undefined' ? window : this));
