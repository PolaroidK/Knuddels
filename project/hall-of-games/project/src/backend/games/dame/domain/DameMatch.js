// Hält serverautoritativ Spielstand, Schlagketten und Gewinnbedingungen von Knuddel-Dame.
HOG.game.createDameMatch = function (boardRules) {
  var games = {}, serial = 0, snapshot = HOG.game.createDameSnapshot(boardRules);
  function id(value) { return String(value); }
  function get(playerId) { return games[id(playerId)] || null; }
  function player(game, playerId) { return game && game.players.filter(function (entry) { return entry.id === id(playerId); })[0]; }
  function other(game, entry) { return game.players.filter(function (item) { return item !== entry; })[0]; }
  function finish(game, winner, reason) { game.phase = 'finished'; game.winner = winner.id; game.reason = reason; game.forcedFrom = null; game.notice = winner.nick + ' gewinnt – ' + reason + '.'; return { game: game, notice: game.notice, finished: true }; }
  function advance(game, entry) {
    var next = other(game, entry), moves;
    game.turn = next.id; game.moves += 1; moves = boardRules.legal(game.board, next.side);
    if (!moves.length) { return finish(game, entry, next.nick + ' kann nicht ziehen'); }
    game.notice = next.nick + ' ist am Zug.'; return { game: game, notice: game.notice, finished: false };
  }
  function validMove(moves, from, to) { return moves.filter(function (move) { return move.from === from && move.to === to; })[0] || null; }
  function makeMove(game, entry, from, to) {
    var move, piece, nextJumps, crowned = false;
    if (game.phase !== 'active') { return { error: 'Keine aktive Partie.' }; }
    if (game.turn !== entry.id) { return { error: 'Du bist gerade nicht am Zug.' }; }
    move = validMove(boardRules.legal(game.board, entry.side, game.forcedFrom), from, to);
    if (!move) { return { error: game.forcedFrom !== null ? 'Du musst mit demselben Stein weiterschlagen.' : 'Dieser Dame-Zug ist nicht erlaubt.' }; }
    piece = game.board[from]; game.board[from] = 0; game.board[to] = piece;
    if (move.capture !== null) { game.board[move.capture] = 0; }
    if (Math.abs(piece) === 1 && ((piece === 1 && Math.floor(to / 8) === 0) || (piece === -1 && Math.floor(to / 8) === 7))) { crowned = boardRules.promote(game.board, to); }
    game.last = { type: 'move', player: entry.id, from: from, to: to, capture: move.capture, crowned: crowned };
    if (move.capture !== null && !crowned) { nextJumps = boardRules.jumps(game.board, to); if (nextJumps.length) { game.forcedFrom = to; game.notice = entry.nick + ' schlägt weiter.'; return { game: game, notice: game.notice, chain: true }; } }
    game.forcedFrom = null;
    if (!boardRules.count(game.board, other(game, entry).side)) { return finish(game, entry, other(game, entry).nick + ' hat keine Steine mehr'); }
    return advance(game, entry);
  }
  function createPlayers(input) {
    var colours = ['red', 'blue', 'green', 'purple'], first = input[0], second = input[1];
    return [{ id: id(first.id), nick: String(first.nick), side: 1, colour: colours.indexOf(first.colour) >= 0 ? first.colour : 'red', computer: !!first.computer }, { id: id(second.id), nick: String(second.nick), side: -1, colour: colours.indexOf(second.colour) >= 0 && second.colour !== first.colour ? second.colour : 'blue', computer: !!second.computer }];
  }
  return { start: function (input) {
    var players, game;
    if (!input || input.length !== 2 || get(input[0].id) || get(input[1].id)) { return { error: 'Dame wird zu zweit gespielt.' }; }
    players = createPlayers(input); game = { id: 'dame-' + (++serial), players: players, board: boardRules.create(), turn: players[0].id, forcedFrom: null, phase: 'active', moves: 0, winner: null, reason: null, last: null, notice: players[0].nick + ' beginnt.' }; players.forEach(function (entry) { games[entry.id] = game; }); return { game: game, notice: game.notice };
  }, move: function (playerId, from, to) { var game = get(playerId), entry = player(game, playerId); return !entry ? { error: 'Keine aktive Partie.' } : makeMove(game, entry, from, to); }, timeout: function (game) { var entry = game && player(game, game.turn); return !entry ? { error: 'Der Zug ist nicht mehr aktiv.' } : finish(game, other(game, entry), entry.nick + ' hat die Zugzeit überschritten'); }, resign: function (playerId, note) { var game = get(playerId), entry = player(game, playerId); return !entry || game.phase !== 'active' ? { error: 'Keine aktive Partie.' } : finish(game, other(game, entry), note || entry.nick + ' gibt auf'); }, snapshot: snapshot, getGame: get, remove: function (game) { if (game) { game.players.forEach(function (entry) { delete games[entry.id]; }); } }, activeGameCount: function () { return Object.keys(games).filter(function (key) { return games[key].players[0].id === key && games[key].phase === 'active'; }).length; } };
};
