// Projiziert genau das persoenliche Wertungsblatt und die erlaubten Entscheidungen.
HOG.game.createKnuddelkreuzSnapshot = function (rules) {
  function player(game, playerId) { return game.players.filter(function (entry) { return entry.id === String(playerId); })[0] || null; }
  function summary(entry) { return { id: entry.id, nick: entry.nick, computer: !!entry.computer, score: rules.score(entry.sheet), misses: entry.sheet.misses, crosses: rules.rows.reduce(function (count, row) { return count + entry.sheet.rows[row.id].length + (entry.sheet.closedRows[row.id] ? 1 : 0); }, 0), resigned: !!entry.resigned }; }
  return function (game, playerId, notice) {
    var me = player(game, playerId), sum, active, whiteOptions, colourOptions;
    if (!me) { return { phase: 'idle', notice: notice || 'Starte eine Knuddelkreuz-Partie.' }; }
    active = game.turn === me.id; sum = game.dice ? game.dice.white[0] + game.dice.white[1] : null;
    whiteOptions = game.phase === 'white' && !game.whiteResponses[me.id] ? rules.openWhiteRows(me.sheet, sum, game.lockedRows) : [];
    colourOptions = game.phase === 'colour' && active ? rules.openColourRows(me.sheet, game.dice, game.lockedRows) : [];
    return { id: game.id, player: { id: me.id, nick: me.nick }, phase: game.phase, turn: active ? 'you' : 'opponent', turnNick: (player(game, game.turn) || {}).nick || '', dice: game.dice, rollId: game.rollId, rows: rules.rows, sheet: me.sheet, rowScores: rules.rows.reduce(function (scores, row) { scores[row.id] = rules.rowScore(me.sheet, row.id); return scores; }, {}), score: rules.score(me.sheet), players: game.players.map(summary), lockedRows: game.lockedRows, whiteSum: sum, canRespondWhite: game.phase === 'white' && !game.whiteResponses[me.id], whiteOptions: whiteOptions, colourOptions: colourOptions, pendingWhite: game.phase === 'white' ? game.players.filter(function (entry) { return !entry.resigned && !game.whiteResponses[entry.id]; }).map(function (entry) { return entry.nick; }) : [], ranking: game.ranking || null, turnDeadline: game.turnDeadline || null, notice: notice || game.notice || '' };
  };
};
