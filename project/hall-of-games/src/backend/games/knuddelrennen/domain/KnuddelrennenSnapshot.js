// Projiziert ein begrenztes Animationsjournal und den vollständigen aktuellen Rennstand.
HOG.game.createKnuddelrennenSnapshot = function (rules) {
  var EVENT_WINDOW = 12;
  function id(value) { return String(value); }
  function lastRoll(game) {
    var rolls = game.events.filter(function (event) { return event.type === 'roll'; }), event = rolls[rolls.length - 1], entry;
    if (!event) { return null; }
    entry = game.players.filter(function (player) { return player.id === event.player; })[0];
    return { seq: event.seq, player: event.player, nick: entry.nick, colour: entry.colour, dice: event.dice, total: event.total, lane: entry.lane, hit: event.total === entry.lane, position: entry.position };
  }
  function viewEvent(event, viewer) {
    var copy = {}; Object.keys(event).forEach(function (key) { copy[key] = event[key]; });
    copy.turn = copy.activePlayer === viewer ? 'you' : 'opponent';
    if (copy.winner) { copy.winner = copy.winner === viewer ? 'you' : 'opponent'; }
    return copy;
  }
  return function (game, playerId, notice, restore) {
    var viewer = id(playerId), current = game.players[game.turnIndex], mine = game.players.filter(function (entry) { return entry.id === viewer; })[0];
    var events = game.events.slice(-EVENT_WINDOW);
    return {
      id: game.id, self: viewer, phase: game.phase, notice: game.phase === 'finished' ? game.notice : notice || game.notice,
      dice: game.dice, lastRoll: lastRoll(game), turn: current && current.id === viewer ? 'you' : 'opponent',
      turnPlayer: current && current.id, turnNick: current && current.nick, turnColour: current && current.colour, turnDeadline: game.turnDeadline || null,
      winner: game.winner === viewer ? 'you' : game.winner ? 'opponent' : null, winnerPlayer: game.winner,
      resigned: !!(mine && !mine.active), draftPlayer: game.phase === 'draft' && current && current.id,
      lanes: rules.sums.map(function (sum) { return { sum: sum, length: rules.length(sum), owner: game.lanes[sum] || null }; }),
      players: game.players.map(function (entry) { return { id: entry.id, nick: entry.nick, colour: entry.colour, computer: entry.computer, active: entry.active, lane: entry.lane || null, position: entry.position || 0 }; }),
      events: events.map(function (event) { return viewEvent(event, viewer); }), eventFloor: events.length ? events[0].seq : game.eventSeq + 1,
      eventSeq: game.eventSeq, restore: !!restore
    };
  };
};
