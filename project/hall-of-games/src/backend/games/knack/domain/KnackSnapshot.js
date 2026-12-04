// Persönliche Projektion: fremde Karten erst bei der Rundenwertung aufdecken.
HOG.game.knackSnapshot = function (game, id, notice, scoring) {
  var me = game.players.filter(function (entry) { return entry.id === id; })[0], result = game.result;
  if (!me) { return { phase: 'idle', notice: notice || '' }; }
  var personalExit = me.eliminated && game.phase !== 'finished';
  return {
    id: game.id, phase: personalExit ? 'finished' : game.phase, personalExit: personalExit, round: game.round, notice: notice || game.notice,
    turn: game.turn === me.id ? 'you' : 'opponent', turnId: personalExit ? null : game.turn,
    action: game.lastAction || null, knocker: game.knocker, remainingKnockTurns: game.remainingKnockTurns,
    turnDeadline: !personalExit && game.phase === 'active' ? game.turnDeadline || null : null,
    player: { id: me.id, nick: me.nick, colour: me.colour, hand: me.hand, value: scoring.value(me.hand), lives: me.lives, swimming: me.swimming, eliminated: me.eliminated, resigned: !!me.resigned },
    players: game.players.map(function (entry) { return { id: entry.id, nick: entry.nick, colour: entry.colour, handCount: entry.hand.length, lives: entry.lives, swimming: entry.swimming, eliminated: entry.eliminated }; }),
    table: game.table,
    legal: { swap: game.phase === 'active' && game.turn === me.id && !me.eliminated, all: game.phase === 'active' && game.turn === me.id && !me.eliminated, push: game.phase === 'active' && game.turn === me.id && !me.eliminated, knock: game.phase === 'active' && game.turn === me.id && !game.knocker && !me.eliminated },
    result: result, winnerId: game.winner,
    winner: game.winner === me.id ? 'you' : game.winner ? 'opponent' : null,
    revealed: game.phase !== 'active' && result && result.kind === 'round' ? game.players.filter(function (entry) { return result.participants.indexOf(entry.id) >= 0; }).map(function (entry) { return { id: entry.id, nick: entry.nick, hand: entry.hand, value: scoring.value(entry.hand) }; }) : []
  };
};
