// Feine Glassplitter sind kurzlebige optische Partikel; grobe tragende Bruchstücke bleiben Physikkörper.
(function () {
  var cuts = ['6% 3%,96% 17%,34% 98%', '4% 21%,81% 2%,96% 95%,29% 74%', '11% 1%,98% 62%,7% 97%', '3% 8%,93% 3%,70% 96%,17% 64%'];
  function render(host, event) {
    var columns = Math.max(2, Math.ceil(event.width / 14)), rows = Math.max(2, Math.ceil(event.height / 16));
    var count = Math.min(28, columns * rows), c = Math.cos(event.angle), s = Math.sin(event.angle);
    for (var i = 0; i < count; i += 1) {
      var node = document.createElement('span'), column = i % columns, row = Math.floor(i / columns);
      var width = Math.max(4, Math.min(15, event.width / columns * (0.65 + i % 3 * 0.12)));
      var height = Math.max(4, Math.min(18, event.height / rows * (0.62 + i % 4 * 0.1)));
      var localX = (column + 0.5) * event.width / columns - event.width / 2;
      var localY = (row + 0.5) * event.height / rows - event.height / 2;
      var x = event.x + localX * c - localY * s, y = event.y + localX * s + localY * c;
      var spread = i * 2.39996, vx = event.vx * 0.22 + Math.cos(spread) * (45 + i % 5 * 18);
      var vy = Math.min(45, event.vy * 0.18) - 55 - i % 6 * 19;
      var spin = event.omega * 0.15 + (i % 2 ? 1 : -1) * (2 + i % 4);
      var duration = 0.65 + i % 5 * 0.055;
      node.className = 'glass-splinter'; node.style.width = width + 'px'; node.style.height = height + 'px';
      node.style.left = x - width / 2 + 'px'; node.style.top = y - height / 2 + 'px'; node.style.clipPath = 'polygon(' + cuts[i % cuts.length] + ')';
      node.style.animationDuration = duration + 's';
      for (var frame = 0; frame <= 4; frame += 1) {
        var time = duration * frame / 4;
        var px = Math.max(width / 2, Math.min(HogKatapultBodies.width - width / 2, x + vx * time)) - x;
        var py = Math.min(HogKatapultBodies.ground - height / 2, y + vy * time + 450 * time * time) - y;
        node.style.setProperty('--glass-' + frame, 'translate(' + px.toFixed(2) + 'px,' + py.toFixed(2) + 'px) rotate(' + (event.angle + spin * time).toFixed(3) + 'rad)');
      }
      node.addEventListener('animationend', function (animation) { animation.currentTarget.remove(); });
      host.appendChild(node);
    }
  }
  window.HogKatapultGlassShatter = { render: render };
}());
