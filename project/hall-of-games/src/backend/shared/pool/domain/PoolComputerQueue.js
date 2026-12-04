// Serverweit serialisierte Computerplanung; jeder Tick wertet höchstens einen Kandidaten.
HOG.game.createPoolPlanningQueue = function (match, onReady, logger) {
  var queue = [], current = null, timer = null, recent = [], announced = false;
  function schedule() { timer = setTimeout(step, 0); if (timer.unref) { timer.unref(); } }
  function log(duration) {
    var now = Date.now();
    recent = recent.filter(function (time) { return now - time < 60000; }); recent.push(now);
    if (!logger || !logger.info) { return; }
    if (recent.length <= 10) { announced = false; logger.info('HOG 8-Ball Computerplanung: ' + duration + ' ms'); return; }
    if (!announced) { logger.info('HOG 8-Ball Computerplanung: ' + recent.length + ' in 60 s (weitere zusammengefasst)'); announced = true; }
  }
  function next() { current = queue.shift() || null; if (current) { current.startedAt = Date.now(); } }
  function step() {
    var shot;
    timer = null; if (!current) { next(); }
    if (!current) { return; }
    if (!match.isComputerTurn(current.game)) { current = null; if (queue.length) { schedule(); } return; }
    shot = current.planner.advance();
    if (!shot) { schedule(); return; }
    log(Date.now() - current.startedAt); onReady(current.game, shot); current = null;
    if (queue.length) { schedule(); }
  }
  return {
    enqueue: function (game) {
      var planner, capacity = match.activeComputerGameCount();
      if (queue.length + (current ? 1 : 0) >= capacity) { return false; }
      planner = match.createComputerPlanner(game); if (!planner) { return false; }
      queue.push({ game: game, planner: planner, startedAt: 0 }); if (!timer && !current) { schedule(); }
      return true;
    }
  };
};
