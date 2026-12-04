// Kapselt spielerbezogene Identitaeten und Wertungsblaetter einer Knuddelkreuz-Partie.
HOG.game.createKnuddelkreuzParticipants = function (rules) {
  function id(value) { return String(value); }
  function sheet() { var rows = {}; rules.rows.forEach(function (row) { rows[row.id] = []; }); return { rows: rows, closedRows: {}, misses: 0 }; }
  function player(game, playerId) { return game.players.filter(function (entry) { return entry.id === id(playerId); })[0] || null; }
  function activePlayers(game) { return game.players.filter(function (entry) { return !entry.resigned; }); }
  function create(entries) { return (entries || []).map(function (entry) { return { id: id(entry.id), nick: String(entry.nick), computer: !!entry.computer, level: entry.level || 'medium', sheet: sheet(), resigned: false }; }); }
  return { id: id, sheet: sheet, player: player, activePlayers: activePlayers, create: create };
};
