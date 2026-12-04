// Hält die autoritativen Regeln, Spielstände und Ereignisse einer Halma-Partie.
HOG.game.createHalmaMatch = function (geometry, moves, computer) {
  var games = {}, serial = 0, colours = ['red', 'yellow', 'green', 'blue', 'purple', 'turquoise'], snapshot = HOG.game.createHalmaSnapshot(geometry, moves);
  function id(value) { return String(value); }
  function get(playerId) { return games[id(playerId)] || null; }
  function current(game) { return game && game.players[game.turnIndex]; }
  function player(game, playerId) { return game && game.players.filter(function (entry) { return entry.id === id(playerId); })[0] || null; }
  function event(game, data) { data.seq = ++game.eventSeq; game.events.push(data); if (game.events.length > 14) { game.events.shift(); } game.last = data; }
  function available(game, entry) { return moves.all(game.pieces, entry.id); }
  function next(game) { game.turnIndex = (game.turnIndex + 1) % game.players.length; game.notice = current(game).nick + ' ist am Zug.'; }
  function complete(game, entry) { return game.pieces.filter(function (piece) { return piece.owner === entry.id; }).every(function (piece) { return geometry.camps(geometry.opposite(entry.seat)).indexOf(piece.position) >= 0; }); }
  function result(game, notice) { return { game: game, notice: notice || game.notice, finished: game.phase === 'finished' }; }
  function seats(total) { return total === 2 ? [0, 3] : total === 3 ? [0, 2, 4] : total === 4 ? [0, 1, 3, 4] : [0, 1, 2, 3, 4, 5]; }
  function createPlayers(input) { var used = {}, positions = seats(input.length); return input.map(function (item, index) { var colour = colours.indexOf(item.colour) >= 0 && !used[item.colour] ? item.colour : colours.filter(function (entry) { return !used[entry]; })[0]; used[colour] = true; return { id: id(item.id), nick: String(item.nick), computer: !!item.computer, level: item.level, colour: colour, seat: positions[index] }; }); }
  function start(input) {
    var players, game, pieces = [];
    if (!input || [2, 3, 4, 6].indexOf(input.length) < 0 || input.some(function (item) { return !item || get(item.id); })) { return { error: 'Halma wird mit zwei, drei, vier oder sechs Spielenden gespielt.' }; }
    players = createPlayers(input); players.forEach(function (entry) { geometry.camps(entry.seat).forEach(function (position, index) { pieces.push({ id: entry.id + '-halma-' + index, owner: entry.id, colour: entry.colour, seat: entry.seat, position: position }); }); });
    game = { id: 'halma-' + (++serial), players: players, pieces: pieces, turnIndex: 0, phase: 'active', winner: null, eventSeq: 0, events: [], last: null, notice: players[0].nick + ' beginnt.' }; players.forEach(function (entry) { games[entry.id] = game; }); return result(game);
  }
  function move(playerId, tokenId, to) {
    var game = get(playerId), entry = player(game, playerId), piece, choice;
    if (!game || game.phase !== 'active' || current(game) !== entry) { return { error: 'Du bist gerade nicht am Zug.' }; }
    piece = game.pieces.filter(function (item) { return item.id === tokenId && item.owner === entry.id; })[0]; choice = piece && available(game, entry).filter(function (item) { return item.token === piece.id; })[0]; choice = choice && choice.routes.filter(function (route) { return route.to === to; })[0];
    if (!piece || !choice) { return { error: 'Dieser Halma-Zug ist nicht erlaubt.' }; }
    event(game, { type: 'move', player: entry.id, token: piece.id, from: piece.position, path: choice.path, to: choice.to, notice: entry.nick + ' zieht.' }); piece.position = choice.to;
    if (complete(game, entry)) { game.phase = 'finished'; game.winner = entry.id; game.notice = entry.nick + ' gewinnt Halma!'; event(game, { type: 'finish', player: entry.id, notice: game.notice }); return result(game); }
    next(game); return result(game);
  }
  function timeout(game) { var entry = game && current(game), choices, choice; if (!game || game.phase !== 'active' || !entry) { return { error: 'Der Zug ist nicht mehr aktiv.' }; } choices = available(game, entry); choice = choices[0] && choices[0].routes[0]; if (!choice) { next(game); game.notice = entry.nick + ' kann nicht ziehen – der Zug geht weiter.'; return result(game); } choice = move(entry.id, choices[0].token, choice.to); if (!choice.error) { choice.notice = entry.nick + ' hat die Zugzeit überschritten – ein erlaubter Zug wurde ausgeführt.'; choice.game.notice = choice.notice; choice.game.last.notice = choice.notice; } return choice; }
  return { start: start, move: move, timeout: timeout, snapshot: snapshot, getGame: get, available: available, computerMove: function (game) { var entry = current(game), choice; if (!game || game.phase !== 'active' || !entry.computer) { return { error: 'Kein Computerzug möglich.' }; } choice = computer.choose(game, available(game, entry), entry); return choice ? move(entry.id, choice.token, choice.to) : { error: 'Keine Züge verfügbar.' }; }, resign: function (playerId) { var game = get(playerId), entry = player(game, playerId), winner; if (!game || game.phase !== 'active' || !entry) { return { error: 'Keine aktive Partie.' }; } winner = game.players.filter(function (item) { return item !== entry; })[0]; game.phase = 'finished'; game.winner = winner.id; game.notice = winner.nick + ' gewinnt – ' + entry.nick + ' gibt auf.'; event(game, { type: 'finish', player: winner.id, notice: game.notice }); return result(game); }, remove: function (game) { if (game) { game.players.forEach(function (entry) { delete games[entry.id]; }); } }, activeGameCount: function () { return Object.keys(games).filter(function (key) { return games[key].players[0].id === key; }).length; } };
};
