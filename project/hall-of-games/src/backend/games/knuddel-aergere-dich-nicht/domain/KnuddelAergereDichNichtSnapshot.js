// Projiziert den autoritativen Spielstand samt Ereignisjournal für eine einzelne Person.
HOG.game.createKnuddelAergereDichNichtSnapshot = function (board, journal) {
  function id(value) { return String(value); }
  function player(game, playerId) { return game.players.filter(function (entry) { return entry.id === id(playerId); })[0] || null; }
  function current(game) { return game.players[game.turnIndex]; }
  function lastRoll(game) {
    var rolls = game.events.filter(function (event) { return event.type === 'roll'; }), event = rolls[rolls.length - 1], entry;
    if (!event) { return null; }
    entry = player(game, event.player);
    return { seq: event.seq, player: entry.id, nick: entry.nick, colour: entry.colour, dice: event.dice };
  }
  return function (game, playerId, notice, restore) {
    var me = player(game, playerId), turn = current(game), tokens = [], events = journal.project(game, playerId);
    game.players.forEach(function (entry) { entry.tokens.forEach(function (item) { tokens.push({ id: item.id, owner: entry.id, colour: entry.colour, seat: entry.seat, progress: item.progress }); }); });
    return { id: game.id, self: id(playerId), phase: game.phase, abandoned: !!game.abandoned, notice: game.phase === 'finished' ? game.notice : notice || game.notice, turnPlayer: turn && turn.id, turnNick: turn && turn.nick, winnerPlayer: game.winner, turn: turn && turn.id === id(playerId) ? 'you' : 'opponent', turnColour: turn && turn.colour, turnDeadline: game.turnDeadline || null, dice: game.dice, lastRoll: lastRoll(game), rollsLeft: game.rollsLeft, legal: me && turn === me && game.phase === 'move' ? game.legal.slice() : [], players: game.players.map(function (entry) { return { id: entry.id, nick: entry.nick, colour: entry.colour, seat: entry.seat, computer: entry.computer, place: entry.place || null, home: entry.tokens.filter(function (item) { return item.progress < 0; }).length, goal: entry.tokens.filter(function (item) { return board.isGoal(item.progress); }).length }; }), tokens: tokens, last: game.last ? journal.projectEvent(game.last, playerId) : null, events: events, eventFloor: events.length ? events[0].seq : game.eventSeq + 1, eventSeq: game.eventSeq, restore: !!restore, winner: game.winner === id(playerId) ? 'you' : game.winner ? 'opponent' : null };
  };
};
