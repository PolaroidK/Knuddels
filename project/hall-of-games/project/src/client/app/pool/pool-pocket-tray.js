// Verwaltet die kompakte Ablage der im Stoß versenkten Objektkugeln.
(function () {
  function create(host) {
    var tray = document.createElement('aside'); tray.className = 'pool-pocket-tray'; host.appendChild(tray); host.hidden = true;
    return {
      reset: function () { while (tray.firstChild) { tray.removeChild(tray.firstChild); } host.hidden = true; },
      store: function (ball) {
        var node;
        if (ball.id === 'cue' || ball.stored) { return; }
        ball.stored = true; node = document.createElement('img'); node.className = 'pool-pocket-ball'; node.dataset.ball = ball.id; node.src = window.HogPoolBallRenderer.source(ball.id); node.alt = 'Versenkte Kugel ' + ball.id; node.draggable = false; tray.appendChild(node); host.hidden = false;
      }
    };
  }
  window.HogPoolPocketTray = { create: create };
}());
