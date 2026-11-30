// Übernimmt ausschließlich bereits vollständig gezeigte Würfe, Schritte und Rückzüge.
(function () {
  function apply(state, event) {
    var piece, active;
    if (event.type === 'roll' || event.type === 'turn') {
      active = state.players.filter(function (player) { return player.id === event.activePlayer; })[0];
      state.phase = event.phase; state.turn = event.turn; state.turnPlayer = event.activePlayer; state.turnNick = active.nick; state.turnColour = active.colour;
      state.dice = event.dice; state.rollsLeft = event.rollsLeft; state.legal = (event.legal || []).slice();
      if (event.type === 'roll') { state.lastRoll = { seq: event.seq, player: active.id, nick: active.nick, colour: active.colour, dice: event.dice }; }
    } else if (event.type === 'move' || event.type === 'hit') {
      piece = state.tokens.filter(function (item) { return item.id === event.token; })[0]; if (piece) { piece.progress = event.to; }
      state.players.forEach(function (player) {
        var tokens = state.tokens.filter(function (item) { return item.owner === player.id; });
        player.home = tokens.filter(function (item) { return item.progress < 0; }).length; player.goal = tokens.filter(function (item) { return item.progress >= 40; }).length;
      });
    } else if (event.type === 'finish') { state.phase = 'finished'; state.abandoned = !!event.abandoned; state.winner = event.winner; state.winnerPlayer = event.activePlayer; state.legal = []; }
    state.notice = event.notice || state.notice; state.eventSeq = event.seq;
  }
  window.HogAergereEventState = { apply: apply };
}());
