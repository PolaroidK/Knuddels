// Wendet ausschließlich die persönlichen Journalereignisse des Gänsespiels an.
(function () {
  function apply(state, event) {
    var entry = state.players.filter(function (player) { return player.id === event.player; })[0];
    var active = state.players.filter(function (player) { return player.id === event.activePlayer; })[0];
    if (event.type === 'roll') { state.phase = 'moving'; state.dice = event.dice; state.lastRoll = { seq: event.seq, dice: event.dice, player: event.player, nick: entry.nick, colour: entry.colour, automatic: event.automatic }; }
    if (['move', 'gooseMove', 'bridge', 'maze', 'death', 'firstNine', 'release', 'collision'].indexOf(event.type) >= 0 && entry) { entry.position = event.to; }
    if (event.type === 'skip' && entry) { entry.skipTurns = Math.max(0, entry.skipTurns - 1); }
    if (event.type === 'bridge' || event.type === 'inn') { entry.skipTurns = 1; }
    if (event.type === 'turn') { state.phase = 'roll'; state.dice = null; state.turn = event.turn; state.turnPlayer = event.activePlayer; if (active) { state.turnNick = active.nick; state.turnColour = active.colour; } }
    if (event.type === 'finish') { state.phase = 'finished'; state.winner = event.winner; state.winnerPlayer = event.winnerPlayer; state.endReason = event.reason; }
    if (event.type === 'resign' && entry) { entry.active = false; if (entry.id === state.self) { state.resigned = true; } }
    state.notice = event.notice || state.notice;
  }
  window.HogGansEventState = { apply: apply };
}());
