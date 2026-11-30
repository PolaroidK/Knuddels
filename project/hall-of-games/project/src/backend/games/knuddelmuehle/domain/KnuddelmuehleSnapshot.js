// Projiziert einen Mühlestand in eine kleine, clienttaugliche Sicht.
HOG.game.createKnuddelmuehleSnapshot = function (geometry) {
  function id(value) { return String(value); }
  function player(game, playerId) { return game.players.filter(function (entry) { return entry.id === id(playerId); })[0]; }
  function other(game, playerId) { return game.players.filter(function (entry) { return entry.id !== id(playerId); })[0]; }
  function occupied(game, token) { return game.board.filter(function (value) { return value === token; }).length; }
  function lines(game, token) { return geometry.mills.filter(function (line) { return line.every(function (point) { return game.board[point] === token; }); }); }
  function legalMoves(game, entry) { var moves = {}, from, targets, empty = game.board.map(function (value, point) { return value ? null : point; }).filter(function (point) { return point !== null; }); if (entry.toPlace) { return { type: 'place', points: empty }; } for (from = 0; from < 24; from += 1) { if (game.board[from] === entry.token) { targets = occupied(game, entry.token) === 3 ? empty : geometry.neighbours[from].filter(function (point) { return !game.board[point]; }); if (targets.length) { moves[from] = targets; } } } return { type: occupied(game, entry.token) === 3 ? 'fly' : 'move', moves: moves }; }
  return function (game, playerId, notice) {
    var me, rival, legal = null, removable, marked = {};
    if (!game) { return { phase: 'idle', notice: notice || 'Starte eine neue Knuddelmühle-Partie.' }; }
    me = player(game, playerId); rival = other(game, playerId);
    if (game.phase === 'active' && game.turn === me.id) { if (game.pending) { removable = game.board.map(function (value, point) { return value === rival.token ? point : null; }).filter(function (point) { return point !== null; }); lines(game, rival.token).forEach(function (line) { line.forEach(function (point) { marked[point] = true; }); }); if (removable.some(function (point) { return !marked[point]; })) { removable = removable.filter(function (point) { return !marked[point]; }); } legal = { type: 'remove', points: removable }; } else { legal = legalMoves(game, me); } }
    marked = {}; game.players.forEach(function (entry) { lines(game, entry.token).forEach(function (line) { line.forEach(function (point) { marked[point] = true; }); }); });
    function view(entry) { return { nick: entry.nick, token: entry.token, colour: entry.colour, computer: entry.computer, toPlace: entry.toPlace, onBoard: occupied(game, entry.token), lost: 9 - entry.toPlace - occupied(game, entry.token) }; }
    return { id: game.id, phase: game.phase, board: game.board.slice(), player: view(me), opponent: view(rival), turn: game.turn === me.id ? 'you' : 'opponent', step: game.pending ? 'remove' : me.toPlace ? 'place' : occupied(game, me.token) === 3 ? 'fly' : 'move', legal: legal, last: game.last, mills: Object.keys(marked).map(Number), moves: game.moves, winner: game.phase === 'finished' ? (game.winner ? game.winner === me.id ? 'you' : 'opponent' : 'draw') : null, reason: game.reason, turnDeadline: game.turnDeadline || null, notice: notice || game.notice || '' };
  };
};
