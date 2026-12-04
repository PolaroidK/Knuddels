// Überträgt ein bereits sichtbar abgespieltes Ereignis auf den lokalen Darstellungsstand.
(function () {
  function apply(state, event) {
    var entry = state.players.filter(function (player) { return player.id === event.player; })[0], active;
    if (event.type === 'draftPick' && entry) {
      entry.lane = event.lane; entry.position = 0;
      state.lanes.forEach(function (lane) { if (lane.sum === event.lane) { lane.owner = entry.id; } });
    } else if (event.type === 'roll' && entry) {
      state.dice = event.dice;
      state.lastRoll = { seq: event.seq, player: entry.id, nick: entry.nick, colour: entry.colour, dice: event.dice, total: event.total, lane: entry.lane, hit: event.total === entry.lane, position: entry.position };
    } else if (event.type === 'move' && entry) {
      entry.position = event.to; if (state.lastRoll && state.lastRoll.player === entry.id) { state.lastRoll.position = event.to; }
    } else if (event.type === 'turn' || event.type === 'draft') {
      active = state.players.filter(function (player) { return player.id === event.activePlayer; })[0];
      state.phase = event.type === 'draft' ? 'draft' : 'roll'; state.turn = event.turn; state.turnPlayer = event.activePlayer;
      state.turnNick = active.nick; state.turnColour = active.colour; state.dice = null;
    } else if (event.type === 'resign' && entry) {
      entry.active = false; if (entry.id === state.self) { state.resigned = true; }
    } else if (event.type === 'finish') { state.phase = 'finished'; state.winner = event.winner; state.winnerPlayer = event.player; }
    state.notice = event.notice || state.notice; state.eventSeq = event.seq;
  }
  window.HogRennenEventState = { apply: apply };
}());
