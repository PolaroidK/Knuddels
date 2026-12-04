// Deterministischer Gegner: kleine, in Schritten auswertbare Probestöße.
HOG.game.poolComputerBudget = { candidates: { easy: 2, medium: 3, hard: 4 }, probeSteps: 600 };
HOG.game.createPoolShotPlanner = function (board, allowed, options) {
  var geo = HOG.game.poolPhysics.geometry(), choices = [], cue, index, candidateIndex = 0, target, pocket, best, done = false, budget = HOG.game.poolComputerBudget;
  options = options || {}; allowed = allowed || [];
  function length(x, y) { return Math.sqrt(x * x + y * y); }
  function ball(id) { var i; for (i = 0; i < board.balls.length; i += 1) { if (String(board.balls[i].id) === String(id) && (!board.balls[i].out || String(id) === 'cue')) { return board.balls[i]; } } return null; }
  function clear(from, to, ignored) {
    var i, item, dx = to.x - from.x, dy = to.y - from.y, distance = length(dx, dy) || 1, along, side;
    for (i = 0; i < board.balls.length; i += 1) { item = board.balls[i]; if (item.out || item === ignored || item === from || item.id === 'cue') { continue; } along = ((item.x - from.x) * dx + (item.y - from.y) * dy) / distance; if (along <= 0 || along >= distance) { continue; } side = Math.abs((item.x - from.x) * dy - (item.y - from.y) * dx) / distance; if (side < geo.radius * 2.05) { return false; } }
    return true;
  }
  function add(from, to, power, priority, callBall, callPocket) { var dx = to.x - from.x, dy = to.y - from.y, distance = length(dx, dy) || 1; choices.push({ shot: { dx: dx / distance, dy: dy / distance, power: power, cueX: from.x, cueY: from.y, callBall: callBall, callPocket: callPocket }, priority: priority }); }
  function potentialPot(object, hole) {
    var awayX = object.x - hole[0], awayY = object.y - hole[1], away = length(awayX, awayY) || 1, contact = { x: object.x + awayX * geo.radius * 2 / away, y: object.y + awayY * geo.radius * 2 / away };
    if (clear(object, { x: hole[0], y: hole[1] }, object) && clear(cue, contact, object)) { add(cue, contact, 58, length(cue.x - contact.x, cue.y - contact.y) + away, object.id, geo.pockets.indexOf(hole)); add(cue, contact, 76, length(cue.x - contact.x, cue.y - contact.y) + away + .08, object.id, geo.pockets.indexOf(hole)); }
  }
  function fallback() { return { dx: 1, dy: 0, power: 60, cueX: cue && cue.x, cueY: cue && cue.y }; }
  if (!board || !board.balls) { return { advance: function () { done = true; return fallback(); }, isDone: function () { return done; } }; }
  cue = ball('cue'); if (!cue) { return { advance: function () { done = true; return fallback(); }, isDone: function () { return done; } }; }
  if (options.ballInHand) { cue = { id: 'cue', x: geo.width * .25, y: geo.height / 2, out: false }; }
  if (options.breakShot) { target = ball(1) || ball(allowed[0]); if (target) { add(cue, target, 100, 0); } }
  else { for (index = 0; index < allowed.length; index += 1) { target = ball(allowed[index]); if (!target) { continue; } for (pocket = 0; pocket < geo.pockets.length; pocket += 1) { if (allowed[index] === 8 && options.eightTarget !== undefined && pocket !== options.eightTarget) { continue; } potentialPot(target, geo.pockets[pocket]); } add(cue, target, 58, length(cue.x - target.x, cue.y - target.y)); } }
  choices.sort(function (one, two) { return one.priority - two.priority; });
  if (options.breakShot && choices.length) { best = { shot: choices[0].shot }; done = true; }
  while (choices.length > (budget.candidates[options.level] || budget.candidates.medium)) { choices.pop(); }
  return {
    advance: function () {
      var choice;
      if (done) { return best ? best.shot : fallback(); }
      if (candidateIndex >= choices.length) { done = true; return best ? best.shot : fallback(); }
      choice = choices[candidateIndex];
      if (!best) { best = { shot: choice.shot }; }
      candidateIndex += 1; if (candidateIndex >= choices.length) { done = true; }
      return done ? best.shot : null;
    },
    isDone: function () { return done; }
  };
};
// Kompatibilität für reine Strategietests; der Server verwendet ausschließlich den schrittweisen Planer.
HOG.game.planPoolShot = function (board, allowed, options) { var planner = HOG.game.createPoolShotPlanner(board, allowed, options), shot; while (!planner.isDone()) { shot = planner.advance(); } return shot || planner.advance(); };
