// Projiziert einen Dame-Stand in eine kleine, rein ansichtsbezogene Client-Sicht.
HOG.game.createDameSnapshot = function (boardRules) {
  function id(value) { return String(value); }
  function player(game, playerId) { return game.players.filter(function (entry) { return entry.id === id(playerId); })[0]; }
  function rival(game, entry) { return game.players.filter(function (item) { return item !== entry; })[0]; }
  function view(entry, game) { return { nick: entry.nick, side: entry.side, colour: entry.colour, computer: entry.computer, pieces: boardRules.count(game.board, entry.side), kings: game.board.filter(function (piece) { return piece === entry.side * 2; }).length }; }
  return function (game, playerId, notice) {
    var me, other, moves;
    if (!game) { return { phase: 'idle', notice: notice || 'Starte eine Dame-Partie.' }; }
    me = player(game, playerId); other = rival(game, me); moves = game.phase === 'active' && game.turn === me.id ? boardRules.legal(game.board, me.side, game.forcedFrom) : [];
    return { id: game.id, phase: game.phase, board: game.board.slice(), player: view(me, game), opponent: view(other, game), turn: game.turn === me.id ? 'you' : 'opponent', legal: moves, forcedFrom: game.forcedFrom, last: game.last, winner: game.phase === 'finished' ? game.winner === me.id ? 'you' : 'opponent' : null, reason: game.reason || null, turnDeadline: game.turnDeadline || null, notice: notice || game.notice || '' };
  };
};
