// Markiert ausschließlich das für die schwarze Acht vorgesehene Loch.
(function () {
  function create(root, geometry) {
    var marker = document.createElement('i');
    marker.className = 'pool-target-pocket'; marker.hidden = true; marker.setAttribute('aria-hidden', 'true'); root.appendChild(marker);
    function percent(value, maximum) { return (value / maximum * 100).toFixed(4) + '%'; }
    return {
      set: function (index) {
        var pocket = geometry.pockets[index];
        marker.hidden = !pocket;
        if (!pocket) { return; }
        marker.style.left = percent(geometry.image.felt[0] + pocket[0] / geometry.image.scale, geometry.image.width);
        marker.style.top = percent(geometry.image.felt[3] - pocket[1] / geometry.image.scale, geometry.image.height);
      }
    };
  }
  window.HogPoolPocketTarget = { create: create };
}());
