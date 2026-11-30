// Rendert die maßhaltigen Billardkugeln ausschließlich aus den vorbereiteten PNG-Assets.
(function () {
  var ASSET = window.HogPoolBallAssetBase || '../../assets/pool/balls/pool-ball-';
  var VERSION = window.HogPoolBallAssetVersion || 'v4';
  // Gemessene längste Kugelachse in den 288px-PNGs; transparenter Rand ist kein Spielradius.
  var DIAMETERS = { cue: 249, 1: 249, 2: 250, 3: 250, 4: 249, 5: 249, 6: 250, 7: 249, 8: 250, 9: 247, 10: 248, 11: 250, 12: 242, 13: 248, 14: 250, 15: 242, black: 249, blue: 251, brown: 251, green: 251, pink: 251, red: 251, yellow: 251 };
  function source(id) {
    var custom = window.HogPoolBallAssetPath && window.HogPoolBallAssetPath(id);
    var path = custom || ASSET + (id === 'cue' ? 'cue' : id) + '-' + VERSION + '.png';
    return window.HogAssetUrl ? HogAssetUrl(path) : path;
  }
  function preload() { var id, image; if (window.HogPoolBallAssetPath) { return; } for (id = 1; id <= 15; id += 1) { image = new Image(); image.src = source(id); } image = new Image(); image.src = source('cue'); }
  function create(root, geometry, onPocketed) {
    function percent(value, maximum) { return (value / maximum * 100).toFixed(4) + '%'; }
    function position(ball) { return { left: percent(geometry.image.felt[0] + ball.x / geometry.image.scale, geometry.image.width), top: percent(geometry.image.felt[3] - ball.y / geometry.image.scale, geometry.image.height) }; }
    function add(ball) {
      var node = ball.node || document.createElement('img');
      node.className = 'pool-ball' + (ball.id === 'cue' ? ' cue' : ''); node.dataset.ball = ball.id; node.src = source(ball.id); node.alt = ball.id === 'cue' ? 'Weiße Kugel' : 'Kugel ' + ball.id; node.draggable = false;
      var key = String(ball.id).indexOf('red-') === 0 ? 'red' : ball.id, diameter = DIAMETERS[key] || 250;
      node.style.setProperty('--pool-ball-size', geometry.radius * 2 / geometry.image.scale / geometry.image.width * 100 * 288 / diameter + '%');
      if (!node.parentNode) { root.appendChild(node); } ball.node = node;
    }
    function render(ball) {
      var at = position(ball), node = ball.node, wasOut = node.dataset.out === 'true';
      node.style.left = at.left; node.style.top = at.top;
      if (ball.out && !wasOut) { if (ball.settled) { node.hidden = true; onPocketed(ball); } else { node.hidden = false; node.classList.add('sinking'); onPocketed(ball); window.setTimeout(function () { if (node.dataset.out === 'true') { node.hidden = true; } }, 240); } }
      if (!ball.out) { node.hidden = false; node.classList.remove('sinking'); }
      node.dataset.out = ball.out ? 'true' : 'false'; ball.settled = false;
    }
    function clear() { while (root.querySelector('.pool-ball')) { root.removeChild(root.querySelector('.pool-ball')); } }
    return { add: add, clear: clear, renderAll: function (balls) { var index; for (index = 0; index < balls.length; index += 1) { render(balls[index]); } } };
  }
  preload();
  window.HogPoolBallRenderer = { create: create, source: source, preload: preload };
}());
