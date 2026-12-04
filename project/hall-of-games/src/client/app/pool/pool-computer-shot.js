// Steuert Vorschau, Animation und Abbruch eines Computerstoßes.
(function () {
  function create(table, update, show, toast) {
    var active = false, timer = null, pending = null;
    function start(shot) {
      var aimDelay = Math.max(600, Math.min(2000, Number(shot.aimDelay) || 1200));
      active = true;
      if (shot.board) { table.loadBoard(shot.board, true); }
      table.previewShot(shot); show('Computer ist am Zug und richtet den Kö aus …'); toast();
      if (timer) { window.clearTimeout(timer); }
      timer = window.setTimeout(function () { timer = null; show('Computer stößt …'); table.playShot(shot); update(); }, aimDelay);
      update();
    }
    function stop() { if (timer) { window.clearTimeout(timer); timer = null; } active = false; pending = null; }
    return { start: start, stop: stop, finish: function () { active = false; }, isActive: function () { return active; }, queue: function (shot) { pending = shot; }, startPending: function () { var shot = pending; pending = null; if (shot) { start(shot); } } };
  }
  window.HogPoolComputerShot = { create: create };
}());
