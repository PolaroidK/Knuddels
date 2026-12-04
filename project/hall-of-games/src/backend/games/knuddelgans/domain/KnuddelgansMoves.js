// Führt Feldbewegungen und die bestätigte Gans-/Sonderfeldvariante aus.
HOG.game.createKnuddelgansMoves = function (rules, record, turns) {
  function move(game, entry, to, type, notice, via) {
    var from = entry.position, other = game.players.filter(function (person) { return person !== entry && person.active && person.position === to; })[0];
    var event = { player: entry.id, activePlayer: entry.id, from: from, to: to, notice: notice || entry.nick + ' zieht auf Feld ' + to + '.' };
    if (via) { event.via = via; } entry.position = to; record(game, type || 'move', event);
    if (!other) { return; }
    other.position = from;
    record(game, to === 31 || to === 52 ? 'release' : 'collision', { player: other.id, activePlayer: entry.id, from: to, to: from, notice: other.nick + (to === 31 || to === 52 ? ' wird abgelöst.' : ' tauscht den Platz mit ' + entry.nick + '.') });
  }
  function bounce(game, entry, total, type, notice) {
    var raw = entry.position + total, target = raw > rules.finish ? rules.finish - (raw - rules.finish) : raw;
    move(game, entry, target, type, raw > rules.finish ? entry.nick + ' prallt auf Feld ' + target + ' zurück.' : notice, raw > rules.finish ? rules.finish : null);
    return target;
  }
  function resolve(game, entry, total, fromGoose) {
    var field = rules.type(entry.position);
    if (entry.position === rules.finish) { turns.finish(game, entry); return 'finished'; }
    if (field === 'goose' && !fromGoose) {
      record(game, 'goose', { player: entry.id, activePlayer: entry.id, from: entry.position, notice: 'Gans! ' + entry.nick + ' zieht dieselbe Augenzahl noch einmal.' });
      bounce(game, entry, total, 'gooseMove', 'Gans-Sprung'); resolve(game, entry, total, true);
      if (game.phase === 'finished') { return 'finished'; }
      if (turns.blocked(entry) || entry.skipTurns) { return 'next'; }
      game.phase = 'roll'; game.dice = null; game.notice = 'Gans! ' + entry.nick + ' darf nochmals würfeln.';
      record(game, 'turn', { activePlayer: entry.id, notice: game.notice }); return 'again';
    }
    if (field === 'bridge') { move(game, entry, 12, 'bridge', 'Die Brücke führt ' + entry.nick + ' auf Feld 12.'); entry.skipTurns = 1; return 'next'; }
    if (field === 'inn') { entry.skipTurns = 1; record(game, 'inn', { player: entry.id, activePlayer: entry.id, from: 19, to: 19, notice: entry.nick + ' bleibt eine Runde in der Herberge.' }); }
    if (field === 'maze') { move(game, entry, 30, 'maze', 'Das Labyrinth führt zurück auf Feld 30.'); }
    if (field === 'death') { move(game, entry, 1, 'death', 'Der Tod schickt ' + entry.nick + ' zurück auf Feld 1.'); }
    if (field === 'well' || field === 'prison') { record(game, field, { player: entry.id, activePlayer: entry.id, from: entry.position, to: entry.position, notice: entry.nick + ' wartet, bis jemand ihn ablöst.' }); }
    return 'next';
  }
  return { resolve: resolve, move: move, bounce: bounce };
};
