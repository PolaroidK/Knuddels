// Erstellt einen kleinen, spielerspezifischen Blick auf den serverseitigen Spielstand.
HOG.game.createKnuddelleiterSnapshot = function () {
  // Der Client zeigt zwölf Würfe; ein kurzes Ereignisfenster hält auch lange Partien versendbar.
  var HISTORY_WINDOW = 12;
  function id(value) { return String(value); }
  function viewEvent(entry, playerId) {
    var event = {}, key;
    Object.keys(entry).forEach(function (name) { event[name] = entry[name]; });
    if (event.activePlayer) { event.turn = event.activePlayer === id(playerId) ? 'you' : 'opponent'; }
    if (event.winner) { event.winnerPlayer = event.winner; event.winner = event.winner === id(playerId) ? 'you' : 'opponent'; }
    return event;
  }
  return function (game, playerId, notice, restore) {
    var current = game.players[game.turnIndex], mine = game.players.filter(function (entry) { return entry.id === id(playerId); })[0];
    return { id: game.id, self: id(playerId), phase: game.phase, resigned: !!(mine && !mine.active), notice: notice || game.notice, turn: current && current.id === id(playerId) ? 'you' : 'opponent', turnPlayer: current && current.id, turnNick: current && current.nick, turnColour: current && current.colour, turnDeadline: game.turnDeadline || null, dice: game.dice, players: game.players.map(function (entry) { return { id: entry.id, nick: entry.nick, colour: entry.colour, computer: entry.computer, active: entry.active, position: entry.position, resigned: !entry.active }; }), diceHistory: game.diceHistory.slice(-HISTORY_WINDOW), lastRoll: game.diceHistory[game.diceHistory.length - 1] || null, lastTransition: game.lastTransition, events: game.events.slice(-HISTORY_WINDOW).map(function (entry) { return viewEvent(entry, playerId); }), eventFloor: game.events.length ? game.events[Math.max(0, game.events.length - HISTORY_WINDOW)].seq : 0, eventSeq: game.eventSeq, winnerPlayer: game.winner, winner: game.winner === id(playerId) ? 'you' : game.winner ? 'opponent' : null, endReason: game.endReason || null, restore: !!restore };
  };
};
