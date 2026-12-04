// Verwaltet ausschließlich Zustand, Teilnehmer und Lebenszyklus einer 8-Ball-Partie.
HOG.game.createEightBallGameState = function () {
  var nextId = 1, games = {}, playerGames = {};
  function player(id, nick, computer) { return { id: String(id), nick: String(nick), computer: !!computer }; }
  function other(game, id) { return game.players[0].id === String(id) ? game.players[1] : game.players[0]; }
  function groupOf(ball) { return ball >= 1 && ball <= 7 ? 'voll' : ball >= 9 && ball <= 15 ? 'halb' : null; }
  function groupBalls(group) { return group === 'voll' ? [1, 2, 3, 4, 5, 6, 7] : [9, 10, 11, 12, 13, 14, 15]; }
  function remaining(game, group) { return groupBalls(group).filter(function (ball) { return game.onTable[ball]; }).length; }
  function resetRack(game) {
    var ball;
    game.board = HOG.game.createPoolBoard(); game.onTable = {}; game.groups = {}; game.eightTargets = {}; game.breakShot = true; game.ballInHand = null; game.ballInHandHead = false; game.breakDecision = null;
    for (ball = 1; ball <= 15; ball += 1) { game.onTable[ball] = true; }
  }
  function rules(settings) { settings = settings || {}; return { allFouls: !!settings.allFouls, callShot: !!settings.callShot, safetyShots: !!settings.safetyShots, eightOpposite: !!settings.eightOpposite }; }
  function create(host, guest, level, settings) {
    var game = { id: '8-' + nextId++, players: [host, guest], turn: host.id, phase: 'active', rolling: false, winner: null, computer: host.computer ? host : guest.computer ? guest : null, mode: host.computer || guest.computer ? 'computer' : 'online', level: level || 'medium', rules: rules(settings), oppositeEight: !!(settings && settings.eightOpposite), turnDeadline: 0, revision: 1, pendingShot: null };
    resetRack(game); games[game.id] = game; playerGames[host.id] = game.id; playerGames[guest.id] = game.id; return game;
  }
  function computer() { return player('computer-' + nextId, 'Caro (KI)', true); }
  function get(id) { return games[playerGames[String(id)]] || null; }
  function remove(game) { if (!game) { return; } game.removed = true; game.players.forEach(function (entry) { delete playerGames[entry.id]; }); delete games[game.id]; HOG.game.clearPoolShot(game); }
  function spotEight(game) { var fresh = HOG.game.createPoolBoard().balls.filter(function (ball) { return ball.id === 8; })[0], eight = game.board.balls.filter(function (ball) { return ball.id === 8; })[0]; if (eight) { eight.x = fresh.x; eight.y = fresh.y; eight.vx = 0; eight.vy = 0; eight.wx = 0; eight.wy = 0; eight.wz = 0; eight.out = false; } else { game.board.balls.push(fresh); } game.onTable[8] = true; }
  return { games: games, player: player, other: other, groupOf: groupOf, groupBalls: groupBalls, remaining: remaining, resetRack: resetRack, spotEight: spotEight, create: create, computer: computer, get: get, remove: remove };
};
