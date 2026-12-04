// Rendert den Queue und bindet die gemeinsame geometrische Zielhilfe ein.
(function () {
  function create(root, geometry) {
    var preview = HogPoolAimRenderer.create(root, geometry), stick = document.createElement('i');
    stick.className = 'pool-cue'; root.appendChild(stick);
    function percent(value, maximum) { return (value / maximum * 100).toFixed(4) + '%'; }
    return {
      render: function (cue, aim, hidden, balls) {
        var dx, dy, size, direction, angle, cueLength, cueHeight, cueGap, tipX, tipY, cueX, cueY;
        preview.render(cue, aim, hidden, balls);
        if (!cue || hidden) { stick.hidden = true; return; }
        dx = aim.x - cue.x; dy = aim.y - cue.y; size = Math.sqrt(dx * dx + dy * dy) || 1; direction = { x: dx / size, y: dy / size };
        angle = Math.atan2(-direction.y, direction.x) * 180 / Math.PI; cueLength = geometry.image.width * .42; cueHeight = cueLength * 267 / 800; cueGap = geometry.radius / geometry.image.scale; tipX = geometry.image.felt[0] + cue.x / geometry.image.scale - direction.x * cueGap; tipY = geometry.image.felt[3] - cue.y / geometry.image.scale + direction.y * cueGap; cueX = tipX - cueLength * .98625; cueY = tipY - cueHeight * .4813;
        stick.hidden = false; stick.style.width = percent(cueLength, geometry.image.width); stick.style.left = percent(cueX, geometry.image.width); stick.style.top = percent(cueY, geometry.image.height); stick.style.setProperty('--cue-angle', angle + 'deg');
      }
    };
  }
  window.HogPoolCueRenderer = { create: create };
}());
