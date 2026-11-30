// Lädt die 3D-Szene; sämtliche Feldwahl und Zustandswiedergabe bleiben im Spielcontroller.
(function () {
  var board = document.getElementById('board'); document.getElementById('game').hidden = false; board.classList.add('three-loading');
  function failed(error) {
    window.HogChess3DError = error;
    document.getElementById('status').textContent = 'Das Schachbrett konnte nicht geladen werden. Bitte öffne die Partie erneut.';
  }
  if (!window.HogChessThree) { failed(new Error('Das lokale 3D-Modul wurde nicht geladen.')); return; }
  window.HogChess3DReady = HogChessThree.create(board, function (index) { HogChessUi.chooseSquare(index); }).then(function (renderer) {
    window.HogChess3D = renderer; board.classList.remove('three-loading'); board.classList.add('webgl-ready');
    HogChessUi.ready(renderer);
    if (window.HogChessViewportResize) { HogChessViewportResize.observe(board, renderer.resize); }
    return renderer;
  }).catch(failed);
}());
