// Liefert dem gemeinsamen Brettfenster die Gans-Geometrie und Bedienelemente.
(function () {
  function byId(id) { return document.getElementById(id); }
  window.HogGansViewport = HogBoardViewport.create({
    viewport: byId('board-viewport'), board: byId('board'),
    smaller: byId('zoom-out'), larger: byId('zoom-in'), fit: byId('zoom-fit'),
    point: HogGansMotion.point
  });
  HogGansAnimation.track(window.HogGansViewport.reveal);
}());
