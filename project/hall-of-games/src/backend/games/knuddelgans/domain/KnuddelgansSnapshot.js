// Projiziert ein begrenztes Journal und den vollständigen persönlichen Spielstand.
HOG.game.createKnuddelgansSnapshot = function () {
  var EVENT_WINDOW = 12;
  function eventFor(entry, playerId) {
    var result = {};
    Object.keys(entry).forEach(function (key) { result[key] = entry[key]; });
    result.turn = result.activePlayer === String(playerId) ? 'you' : 'opponent';
    if (result.type === 'finish') { result.winnerPlayer = result.winner; result.winner = result.winner === String(playerId) ? 'you' : result.winner ? 'opponent' : null; }
    return result;
  }
  return function (game, playerId, notice, restore) {
    var current = game.players[game.turnIndex], mine = game.players.filter(function (entry) { return entry.id === String(playerId); })[0];
    var last = game.events.filter(function (entry) { return entry.type === 'roll'; }).slice(-1)[0], actor = last && game.players.filter(function (entry) { return entry.id === last.player; })[0];
    var events = game.events.slice(-EVENT_WINDOW);
    return { id: game.id, self: String(playerId), phase: game.phase, notice: notice || game.notice, dice: game.dice,
      turn: current && current.id === String(playerId) ? 'you' : 'opponent', turnPlayer: current && current.id, turnNick: current && current.nick, turnColour: current && current.colour,
      turnDeadline: game.turnDeadline || null, winner: game.winner === String(playerId) ? 'you' : game.winner ? 'opponent' : null, winnerPlayer: game.winner, endReason: game.endReason,
      resigned: !!(mine && !mine.active), lastRoll: last ? { seq: last.seq, dice: last.dice, player: last.player, nick: actor.nick, colour: actor.colour, automatic: last.automatic } : null,
      players: game.players.map(function (entry) { return { id: entry.id, nick: entry.nick, colour: entry.colour, computer: entry.computer, active: entry.active, position: entry.position, skipTurns: entry.skipTurns }; }),
      events: events.map(function (entry) { return eventFor(entry, playerId); }), eventFloor: events.length ? events[0].seq : game.eventSeq, eventSeq: game.eventSeq, restore: !!restore };
  };
};
