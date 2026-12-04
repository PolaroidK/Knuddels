// Wendet ausschließlich das persönliche Leiterspiel-Journal auf den sichtbaren Zustand an.
(function () {
  function apply(state, event) {
    var entry = state.players.filter(function (player) { return player.id === event.player; })[0];
    var active = state.players.filter(function (player) { return player.id === event.activePlayer; })[0];
    if (event.type === 'roll') { state.phase = 'moving'; state.dice = event.dice; state.lastRoll = { seq: event.seq, value: event.dice, player: event.player, nick: entry.nick, colour: entry.colour, automatic: event.automatic }; }
    if (['move', 'ladder', 'chute'].indexOf(event.type) >= 0 && entry) { entry.position = event.to; }
    if (event.type === 'turn') { state.phase = 'roll'; state.dice = null; state.turn = event.turn; state.turnPlayer = event.activePlayer; if (active) { state.turnNick = active.nick; state.turnColour = active.colour; } }
    if (event.type === 'finish') { state.phase = 'finished'; state.winner = event.winner; state.winnerPlayer = event.winnerPlayer; }
    if (event.type === 'resign' && entry) { entry.active = false; if (entry.id === state.self) { state.resigned = true; } }
    state.notice = event.notice || state.notice;
  }
  window.HogLeiterEventState = { apply: apply };
}());
