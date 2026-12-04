// Erstellt eine minimale, spielerspezifische Projektion.
HOG.game.createKnuddelmerkmaleSnapshot = function (pieces) {
  function id(value) { return String(value); }
  function player(game, playerId) { return game.players.filter(function (entry) { return entry.id === id(playerId); })[0]; }
  function other(game, playerId) { return game.players.filter(function (entry) { return entry.id !== id(playerId); })[0]; }
  return function (game, playerId, notice) {
    var me, rival, legal = null;
    if (!game) { return { phase: 'idle', notice: notice || 'Starte eine neue Knuddelmerkmale-Partie.' }; }
    me = player(game, playerId); rival = other(game, playerId);
    if (game.phase !== 'finished' && game.turn === me.id) { legal = game.phase === 'choose' ? { type: 'choose', pieces: game.available.slice() } : { type: 'place', fields: game.board.map(function (piece, index) { return piece === null ? index : null; }).filter(function (index) { return index !== null; }) }; }
    return { id: game.id, phase: game.phase, board: game.board.slice(), available: game.available.slice(), pendingPiece: game.pendingPiece, player: { nick: me.nick, colour: me.colour, computer: me.computer }, opponent: { nick: rival.nick, colour: rival.colour, computer: rival.computer }, turn: game.turn === me.id ? 'you' : 'opponent', legal: legal, last: game.last, winner: game.winner ? (game.winner === me.id ? 'you' : 'opponent') : game.phase === 'finished' ? 'draw' : null, reason: game.reason, turnDeadline: game.turnDeadline || null, notice: notice || game.notice || '' };
  };
};
