// Verwaltet Teilnehmer und Tischbestand einer 9-Ball-Partie, jedoch keine Stoßregeln.
HOG.game.createNineBallGameState = function () {
  var nextId = 1, games = {}, playerGames = {};
  function player(id, nick, computer) { return { id: String(id), nick: String(nick), computer: !!computer }; }
  function other(game, id) { return game.players[0].id === String(id) ? game.players[1] : game.players[0]; }
  function lowest(game) { var ball; for (ball = 1; ball <= 9; ball += 1) { if (game.onTable[ball]) { return ball; } } return null; }
  function remaining(game) { return Object.keys(game.onTable).filter(function (id) { return game.onTable[id]; }).length; }
  function resetRack(game) { var ball; game.board = HOG.game.createNineBallBoard(); game.onTable = {}; game.breakShot = true; game.ballInHand = null; game.ballInHandHead = false; for (ball = 1; ball <= 9; ball += 1) { game.onTable[ball] = true; } }
  function create(host, guest, level) {
    var game = { id: '9-' + nextId++, players: [host, guest], turn: host.id, phase: 'active', rolling: false, winner: null, computer: host.computer ? host : guest.computer ? guest : null, mode: host.computer || guest.computer ? 'computer' : 'online', level: level || 'medium', rules: {}, turnDeadline: 0, revision: 1, pendingShot: null };
    resetRack(game); games[game.id] = game; playerGames[host.id] = game.id; playerGames[guest.id] = game.id; return game;
  }
  function computer() { return player('computer-' + nextId, 'Nina (KI)', true); }
  function get(id) { return games[playerGames[String(id)]] || null; }
  function remove(game) { if (!game) { return; } game.removed = true; game.players.forEach(function (entry) { delete playerGames[entry.id]; }); delete games[game.id]; HOG.game.clearPoolShot(game); }
  function spotNine(game) {
    var fresh = HOG.game.createNineBallBoard().balls.filter(function (ball) { return ball.id === 9; })[0], nine = game.board.balls.filter(function (ball) { return ball.id === 9; })[0];
    if (nine) { nine.x = fresh.x; nine.y = fresh.y; nine.vx = 0; nine.vy = 0; nine.wx = 0; nine.wy = 0; nine.wz = 0; nine.out = false; } else { game.board.balls.push(fresh); }
    game.onTable[9] = true;
  }
  return { games: games, player: player, other: other, lowest: lowest, remaining: remaining, resetRack: resetRack, spotNine: spotNine, create: create, computer: computer, get: get, remove: remove };
};
