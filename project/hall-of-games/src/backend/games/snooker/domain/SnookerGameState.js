// Verwaltet Framezustand, Punkte und Kugelpositionen ohne Stoßregeln.
HOG.game.createSnookerGameState = function () {
  var nextId = 1, games = {}, playerGames = {};
  function player(id, nick, computer) { return { id: String(id), nick: String(nick), computer: !!computer }; }
  function other(game, id) { return game.players[0].id === String(id) ? game.players[1] : game.players[0]; }
  function reds(game) { return Object.keys(game.onTable).filter(function (id) { return HOG.game.isSnookerRed(id) && game.onTable[id]; }); }
  function target(game) { return game.expected; }
  function pass(game, id) {
    game.turn = other(game, id).id;
    if (game.expected === 'red' || game.expected === 'colour') { game.expected = reds(game).length ? 'red' : 'yellow'; }
  }
  function create(host, guest, level) {
    var board = HOG.game.createSnookerBoard(), onTable = {};
    board.balls.forEach(function (ball) { if (ball.id !== 'cue') { onTable[ball.id] = true; } });
    var game = { id: 'snooker-' + nextId++, players: [host, guest], board: board, onTable: onTable, scores: {}, turn: host.id, expected: 'red', phase: 'active', rolling: false, winner: null, computer: host.computer ? host : guest.computer ? guest : null, mode: host.computer || guest.computer ? 'computer' : 'online', level: level || 'medium', turnDeadline: 0, revision: 1, pendingShot: null };
    game.scores[host.id] = 0; game.scores[guest.id] = 0; games[game.id] = game; playerGames[host.id] = game.id; playerGames[guest.id] = game.id; return game;
  }
  function computer() { return player('snooker-computer-' + nextId, 'Sven (KI)', true); }
  function get(id) { return games[playerGames[String(id)]] || null; }
  function remove(game) { if (!game) { return; } game.removed = true; game.players.forEach(function (entry) { delete playerGames[entry.id]; }); delete games[game.id]; HOG.game.clearPoolShot(game); }
  return { games: games, player: player, other: other, reds: reds, target: target, pass: pass, create: create, computer: computer, get: get, remove: remove };
};
