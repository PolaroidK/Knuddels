// Serverautoritative Zugfolge und Gewinnprüfung für Knuddelmerkmale.
HOG.game.createKnuddelmerkmaleMatch = function () {
  var games = {}, sequence = 0, pieces = HOG.game.createKnuddelmerkmalePieces(), snapshot = HOG.game.createKnuddelmerkmaleSnapshot(pieces);
  function id(value) { return String(value); }
  function gameFor(playerId) { return games[id(playerId)] || null; }
  function player(game, playerId) { return game && game.players.filter(function (entry) { return entry.id === id(playerId); })[0]; }
  function other(game, playerId) { return game && game.players.filter(function (entry) { return entry.id !== id(playerId); })[0]; }
  function winner(game) { var hit = null; pieces.lines.some(function (line) { var ids = line.map(function (field) { return game.board[field]; }); if (ids.every(function (piece) { return piece !== null; }) && pieces.shared(ids).length) { hit = { line: line, traits: pieces.shared(ids) }; return true; } return false; }); return hit; }
  function finish(game, winnerId, reason) { game.phase = 'finished'; game.winner = winnerId || null; game.reason = reason; game.notice = winnerId ? player(game, winnerId).nick + ' gewinnt – ' + reason + '.' : 'Remis – ' + reason + '.'; }
  function start(list) { var first, second, game;
    if (!list || list.length !== 2 || list.some(function (entry) { return !entry || gameFor(entry.id); })) { return { error: 'Knuddelmerkmale benötigt zwei freie Spielende.' }; }
    first = { id: id(list[0].id), nick: String(list[0].nick), colour: list[0].colour || 'red', computer: !!list[0].computer };
    second = { id: id(list[1].id), nick: String(list[1].nick), colour: list[1].colour || 'blue', computer: !!list[1].computer };
    game = { id: 'merkmale-' + (++sequence), players: [first, second], board: Array(16).fill(null), available: pieces.all().map(function (piece) { return piece.id; }), phase: 'choose', turn: first.id, pendingPiece: null, winner: null, reason: null, last: null, notice: first.nick + ' wählt die Figur für ' + second.nick + '.' };
    games[first.id] = game; games[second.id] = game; return { game: game, notice: game.notice };
  }
  function choose(playerId, pieceId) { var game = gameFor(playerId), me = player(game, playerId), rival;
    if (!game || !me || game.phase !== 'choose') { return { error: 'Es kann gerade keine Figur gewählt werden.' }; }
    if (game.turn !== me.id || game.available.indexOf(pieceId) === -1) { return { error: 'Diese Figur ist nicht verfügbar.' }; }
    rival = other(game, me.id); game.pendingPiece = pieceId; game.phase = 'place'; game.turn = rival.id; game.last = { type: 'choose', piece: pieceId, field: null }; game.notice = me.nick + ' gibt ' + rival.nick + ' eine Figur vor.'; return { game: game, notice: game.notice };
  }
  function place(playerId, field) { var game = gameFor(playerId), me = player(game, playerId), hit;
    if (!game || !me || game.phase !== 'place') { return { error: 'Es kann gerade keine Figur gesetzt werden.' }; }
    if (game.turn !== me.id || !Number.isInteger(field) || field < 0 || field > 15 || game.board[field] !== null) { return { error: 'Dieses Feld ist nicht frei.' }; }
    game.board[field] = game.pendingPiece; game.available.splice(game.available.indexOf(game.pendingPiece), 1); game.last = { type: 'place', piece: game.pendingPiece, field: field }; hit = winner(game);
    if (hit) { finish(game, me.id, 'vier Figuren teilen das Merkmal „' + hit.traits[0] + '“'); return { game: game, notice: game.notice, finished: true }; }
    if (!game.available.length) { finish(game, null, 'das Brett ist vollständig belegt'); return { game: game, notice: game.notice, finished: true }; }
    game.pendingPiece = null; game.phase = 'choose'; game.notice = me.nick + ' wählt die nächste Figur für ' + other(game, me.id).nick + '.'; return { game: game, notice: game.notice };
  }
  return { start: start, choose: choose, place: place, timeout: function (game) { if (!game || game.phase === 'finished') { return { error: 'Keine aktive Partie.' }; } finish(game, other(game, game.turn).id, player(game, game.turn).nick + ' hat die Zugzeit überschritten'); return { game: game, notice: game.notice, finished: true }; }, resign: function (playerId, notice) { var game = gameFor(playerId); if (!game || game.phase === 'finished') { return { error: 'Keine aktive Partie.' }; } finish(game, other(game, playerId).id, notice || player(game, playerId).nick + ' gibt auf'); return { game: game, notice: game.notice, finished: true }; }, snapshot: snapshot, getGame: gameFor, remove: function (game) { if (game) { game.players.forEach(function (entry) { delete games[entry.id]; }); } }, activeGameCount: function () { return Object.keys(games).filter(function (key) { return games[key].players[0].id === key && games[key].phase !== 'finished'; }).length; }, pieces: pieces, winner: winner };
};
