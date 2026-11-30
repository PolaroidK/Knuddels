// Wählt sichere Figuren und gewinnt mögliche Reihen; Stufen unterscheiden die Suche.
HOG.game.createKnuddelmerkmaleComputer = function (match) {
  function random(list) { return list[Math.floor((((HOG.core && HOG.core.random && HOG.core.random.next) || function () { return 0.5; })()) * list.length)]; }
  function wins(game, piece, field) { var copy = { board: game.board.slice() }; copy.board[field] = piece; return match.winner(copy); }
  function safePieces(game) { return game.available.filter(function (piece) { return !game.board.some(function (value, field) { return value === null && wins(game, piece, field); }); }); }
  return { plan: function (game, level, playerId) { var bot = game.players.filter(function (entry) { return entry.computer && entry.id === String(playerId); })[0], candidates, fields, winning, choice; if (!bot || game.turn !== bot.id) { return null; }
    if (game.phase === 'place') { fields = game.board.map(function (piece, field) { return piece === null ? field : null; }).filter(function (field) { return field !== null; }); winning = fields.filter(function (field) { return wins(game, game.pendingPiece, field); }); choice = winning[0] !== undefined ? winning[0] : random(fields); return { type: 'place', field: choice }; }
    candidates = safePieces(game); if (!candidates.length) { candidates = game.available.slice(); } if (HOG.core.aiLevels.normalize(level) === 'easy') { candidates = game.available.slice(); } return { type: 'choose', piece: random(candidates) };
  } };
};
