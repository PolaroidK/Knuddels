// Entscheidet Zugwechsel, ausgesetzte Runden und eine unauflösbare Wartesituation.
HOG.game.createKnuddelgansTurns = function (rules, record) {
  function blocked(entry) { return entry.position === 31 || entry.position === 52; }
  function finish(game, entry, reason) {
    game.phase = 'finished'; game.winner = entry ? entry.id : null; game.endReason = reason || 'goal'; game.turnDeadline = null;
    game.notice = entry ? (reason === 'resign' ? entry.nick + ' gewinnt, nachdem die andere Person aufgegeben hat.' : entry.nick + ' erreicht das Ziel und gewinnt!') : 'Unentschieden: Alle verbliebenen Knuddel warten auf Ablösung.';
    record(game, 'finish', { player: entry && entry.id, activePlayer: entry && entry.id, winner: game.winner, reason: game.endReason, notice: game.notice });
  }
  function next(game, prefix) {
    var active = game.players.filter(function (entry) { return entry.active; }), offset, entry;
    if (!active.length || active.every(blocked)) { finish(game, null, 'blocked'); return; }
    // Eine einzige spielbereite Person darf nach einer ausgesetzten Runde wieder ziehen.
    for (offset = 0; offset < game.players.length * 2; offset += 1) {
      game.turnIndex = (game.turnIndex + 1) % game.players.length; entry = game.players[game.turnIndex];
      if (!entry.active) { continue; }
      if (blocked(entry)) { record(game, 'wait', { player: entry.id, activePlayer: entry.id, notice: entry.nick + ' wartet weiter auf Ablösung.' }); continue; }
      if (entry.skipTurns) { entry.skipTurns -= 1; record(game, 'skip', { player: entry.id, activePlayer: entry.id, notice: entry.nick + ' setzt diese Runde aus.' }); continue; }
      game.phase = 'roll'; game.dice = null; game.notice = (prefix ? prefix + ' ' : '') + entry.nick + ' ist am Zug.';
      record(game, 'turn', { activePlayer: entry.id, notice: game.notice }); return;
    }
  }
  return { blocked: blocked, next: next, finish: finish };
};
