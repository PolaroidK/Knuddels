// Bewertet Snooker-Stöße: Rot/Farbe-Wechsel, Wertung, Fouls und die Schlussfarben.
HOG.game.createSnookerShotResolver = function (state) {
  var CLEARANCE = { yellow: 'green', green: 'brown', brown: 'blue', blue: 'pink', pink: 'black', black: null };
  function colors() { return HOG.game.snookerColors; }
  function find(game, id) { return game.board.balls.filter(function (ball) { return ball.id === id; })[0]; }
  function spot(game, id) {
    var fresh = HOG.game.createSnookerBoard().balls.filter(function (ball) { return ball.id === id; })[0], ball = find(game, id);
    if (!fresh) { return; }
    if (!ball) { ball = { id: id }; game.board.balls.push(ball); }
    ball.x = fresh.x; ball.y = fresh.y; ball.vx = 0; ball.vy = 0; ball.wx = 0; ball.wy = 0; ball.wz = 0; ball.out = false; game.onTable[id] = true;
  }
  function restoreCue(game) { var cue = find(game, 'cue'), fresh = HOG.game.createSnookerBoard().balls[0]; cue.x = fresh.x; cue.y = fresh.y; cue.out = false; cue.vx = 0; cue.vy = 0; cue.wx = 0; cue.wy = 0; cue.wz = 0; }
  function unique(list) { var seen = {}, result = []; (list || []).forEach(function (id) { id = String(id); if (!seen[id]) { seen[id] = true; result.push(id); } }); return result; }
  function targetHit(game, id) { return game.expected === 'red' ? HOG.game.isSnookerRed(id) && game.onTable[id] : game.expected === 'colour' ? colors().indexOf(id) !== -1 && game.onTable[id] : id === game.expected && game.onTable[id]; }
  function targetValue(game) { return game.expected === 'red' ? 1 : game.expected === 'colour' ? 7 : HOG.game.snookerPoints(game.expected); }
  function apply(game, shot) { unique(shot.pocketed).forEach(function (id) { game.onTable[id] = false; }); game.board = shot.board; }
  function foulReason(game, shot) {
    var pocketed = unique(shot.pocketed);
    if (shot.scratch) { return 'Weiße versenkt'; }
    if (!shot.firstBall) { return 'keine Kugel getroffen'; }
    if (!targetHit(game, String(shot.firstBall))) { return 'falsche Kugel zuerst getroffen'; }
    if (pocketed.some(function (id) { return !targetHit(game, id); })) { return 'falsche Kugel versenkt'; }
    if (game.expected !== 'red' && pocketed.length > 1) { return 'mehrere Farben versenkt'; }
    return '';
  }
  function foulPoints(game, shot) { var value = targetValue(game); value = Math.max(value, HOG.game.snookerPoints(String(shot.firstBall || ''))); unique(shot.pocketed).forEach(function (id) { value = Math.max(value, HOG.game.snookerPoints(id)); }); return Math.max(4, value); }
  function foul(game, id, shot, reason) {
    var rival = state.other(game, id), points = foulPoints(game, shot);
    apply(game, shot); unique(shot.pocketed).forEach(function (ball) { if (!HOG.game.isSnookerRed(ball)) { spot(game, ball); } }); if (shot.scratch) { restoreCue(game); }
    game.scores[rival.id] += points; state.pass(game, id); game.rolling = false; game.pendingShot = null; game.revision += 1;
    return { game: game, notice: 'Foul – ' + reason + '. ' + rival.nick + ' erhält ' + points + ' Punkte.' };
  }
  function finish(game) { var a = game.players[0], b = game.players[1]; game.phase = 'finished'; game.rolling = false; game.pendingShot = null; game.winner = game.scores[a.id] === game.scores[b.id] ? null : game.scores[a.id] > game.scores[b.id] ? a.id : b.id; }
  function resolve(game, id, shot) {
    var pocketed, scored, next, rival = state.other(game, id), colour;
    shot = shot || {}; shot.pocketed = shot.pocketed || []; pocketed = unique(shot.pocketed); var reason = foulReason(game, shot);
    if (reason) { return foul(game, id, shot, reason); }
    apply(game, shot); scored = pocketed.length > 0;
    if (!scored) { state.pass(game, id); game.rolling = false; game.pendingShot = null; game.revision += 1; return { game: game, notice: rival.nick + ' ist am Zug.' }; }
    if (game.expected === 'red') { game.scores[String(id)] += pocketed.length; game.expected = 'colour'; }
    else if (game.expected === 'colour') { colour = pocketed[0]; game.scores[String(id)] += HOG.game.snookerPoints(colour); spot(game, colour); game.expected = state.reds(game).length ? 'red' : 'yellow'; }
    else { game.scores[String(id)] += HOG.game.snookerPoints(game.expected); next = CLEARANCE[game.expected]; if (next) { game.expected = next; } else { finish(game); } }
    game.rolling = false; game.pendingShot = null; game.revision += 1;
    if (game.phase === 'finished') { return { game: game, notice: game.winner ? 'Frame beendet.' : 'Frame endet unentschieden.' }; }
    return { game: game, notice: '+ ' + (game.expected === 'colour' ? 'Farbe wählen' : 'Punkte') + ' – du bleibst am Tisch.' };
  }
  function candidates(game) { return game.expected === 'red' ? state.reds(game) : game.expected === 'colour' ? colors().filter(function (id) { return game.onTable[id]; }) : [game.expected]; }
  return { finish: resolve, candidates: candidates };
};
