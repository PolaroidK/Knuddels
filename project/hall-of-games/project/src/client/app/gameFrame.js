// Ergänzt jeden Spiel-Einstieg um den gemeinsamen mobilen Inhaltsrahmen.
(function () {
  function install() {
    var frame = document.querySelector('main');
    if (frame) { frame.classList.add('hog-game-frame'); }
    if (window.HogBoardResult) { HogBoardResult.install(document); }
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', install); } else { install(); }
}());
