// Hält die parallelen Minenfelder und die faire Duellwertung serverautoritativ.
HOG.game.createKnuddelminenMatch = function (boardRules, clock) {
  var games = {}, sequence = 0;
  clock = clock || function () { return Date.now(); };
  var DIFFICULTIES = { easy: { label: 'Entspannt', width: 8, height: 8, mines: 10 }, normal: { label: 'Klassisch', width: 10, height: 10, mines: 18 }, hard: { label: 'Profi', width: 12, height: 12, mines: 30 } };
  function id(value) { return String(value); }
  function gameFor(playerId) { return games[id(playerId)] || null; }
  function player(game, playerId) { return game.players.filter(function (entry) { return entry.id === id(playerId); })[0]; }
  function activePlayers(game) { return game.players.filter(function (entry) { return !entry.complete; }); }
  function complete(game, entry, outcome) {
    entry.complete = true; entry.outcome = outcome; entry.finishedAt = clock();
    if (outcome === 'cleared' && entry.board) { entry.safeRevealed = entry.board.safeCount; }
  }
  function elapsed(game) { return Math.max(0, Math.floor(((game.finishedAt || clock()) - game.startedAt) / 1000)); }
  function finish(game) {
    var ordered;
    game.phase = 'finished';
    game.finishedAt = clock();
    if (game.solo) {
      game.result = { safeRevealed: game.players[0].safeRevealed, seconds: elapsed(game), outcome: game.players[0].outcome };
      game.winner = game.players[0].outcome === 'cleared' ? game.players[0].id : null;
      return;
    }
    ordered = game.players.slice().sort(function (left, right) {
      var score = right.safeRevealed - left.safeRevealed;
      return score || (left.finishedAt || Infinity) - (right.finishedAt || Infinity);
    });
    game.ranking = ordered.map(function (entry, index, list) {
      return { id: entry.id, nick: entry.nick, safeRevealed: entry.safeRevealed, total: entry.safeRevealed, outcome: entry.outcome, place: index && entry.safeRevealed === list[index - 1].safeRevealed && entry.finishedAt === list[index - 1].finishedAt ? index : index + 1 };
    });
    game.winner = ordered[0].safeRevealed === ordered[1].safeRevealed && ordered[0].finishedAt === ordered[1].finishedAt ? null : ordered[0].id;
  }
  function concludeIfDone(game) { if (!activePlayers(game).length) { finish(game); return true; } return false; }
  function indexFor(game, row, column) { return Number.isInteger(row) && Number.isInteger(column) && row >= 0 && column >= 0 && row < game.difficulty.height && column < game.difficulty.width ? row * game.difficulty.width + column : -1; }
  function state(entry, viewer) {
    return { id: entry.id, nick: entry.nick, safeRevealed: entry.safeRevealed, flags: entry.board ? entry.board.cells.filter(function (cell) { return cell.flagged; }).length : 0, complete: entry.complete, outcome: entry.outcome || null, board: viewer && entry.board ? boardRules.projection(entry.board, entry.complete) : null };
  }
  function resultNotice(game) {
    if (game.solo) { return game.players[0].outcome === 'cleared' ? 'Minenfeld geräumt in ' + game.result.seconds + ' Sekunden!' : game.players[0].outcome === 'mine' ? 'Mine erwischt – ' + game.players[0].safeRevealed + ' sichere Felder entdeckt.' : 'Alleinpartie beendet.'; }
    if (!game.winner) { return 'Gleichstand – ihr habt exakt gleich gut geräumt.'; }
    return (player(game, game.winner) || {}).nick + ' gewinnt Knuddelminen!';
  }
  return {
    start: function (players, selectedDifficulty) {
      var difficulty = DIFFICULTIES[selectedDifficulty] || DIFFICULTIES.normal, list = (players || []).map(function (entry) { return { id: id(entry.id), nick: String(entry.nick), board: null, safeRevealed: 0, complete: false, outcome: null, finishedAt: null }; }), unique = {}, game;
      if ((list.length !== 1 && list.length !== 2) || list.some(function (entry) { if (unique[entry.id] || gameFor(entry.id)) { return true; } unique[entry.id] = true; return false; })) { return { error: 'Knuddelminen benötigt einen freien Spieler oder zwei freie Duellpartner.' }; }
      game = { id: 'knuddelminen-' + (++sequence), players: list, phase: 'active', difficulty: difficulty, startedAt: clock(), ranking: null, winner: null, solo: list.length === 1, result: null, finishedAt: null };
      list.forEach(function (entry) { games[entry.id] = game; });
      return { game: game, notice: game.solo ? 'Dein Minenfeld ist bereit. Der erste Klick bleibt sicher.' : 'Beide Minenfelder sind bereit. Der erste Klick bleibt sicher.' };
    },
    reveal: function (playerId, row, column) {
      var game = gameFor(playerId), entry, index, result;
      if (!game || game.phase !== 'active') { return { error: 'Keine aktive Knuddelminen-Partie.' }; }
      entry = player(game, playerId); index = indexFor(game, row, column);
      if (!entry || entry.complete || index < 0) { return { error: 'Dieses Feld ist nicht verfügbar.' }; }
      if (!entry.board) { entry.board = boardRules.create(game.difficulty.width, game.difficulty.height, game.difficulty.mines, index); }
      result = boardRules.reveal(entry.board, index);
      if (!result.changed && !result.exploded) { return { error: 'Dieses Feld ist bereits markiert oder aufgedeckt.' }; }
      entry.safeRevealed += result.changed;
      if (result.exploded) { complete(game, entry, 'mine'); }
      if (entry.safeRevealed === entry.board.safeCount) { complete(game, entry, 'cleared'); }
      if (concludeIfDone(game)) { return { game: game, finished: true, notice: resultNotice(game) }; }
      return { game: game, notice: entry.complete ? entry.nick + ' ist fertig – jetzt zählt dein Feld.' : entry.nick + ' räumt weiter.' };
    },
    flag: function (playerId, row, column) {
      var game = gameFor(playerId), entry, index;
      if (!game || game.phase !== 'active') { return { error: 'Keine aktive Knuddelminen-Partie.' }; }
      entry = player(game, playerId); index = indexFor(game, row, column);
      if (!entry || entry.complete || index < 0) { return { error: 'Dieses Feld ist nicht verfügbar.' }; }
      if (!entry.board) { return { error: 'Decke zuerst ein Feld auf.' }; }
      if (!boardRules.toggleFlag(entry.board, index)) { return { error: 'Dieses Feld kann nicht markiert werden.' }; }
      return { game: game, notice: 'Markierung aktualisiert.' };
    },
    resign: function (playerId, notice) {
      var game = gameFor(playerId), entry, other;
      if (!game || game.phase !== 'active') { return { error: 'Keine aktive Knuddelminen-Partie.' }; }
      entry = player(game, playerId); other = game.players.filter(function (candidate) { return candidate !== entry; })[0];
      complete(game, entry, 'resigned');
      if (game.solo) { finish(game); return { game: game, finished: true, notice: notice || 'Alleinpartie beendet.' }; }
      if (other && !other.complete) { other.safeRevealed = game.difficulty.width * game.difficulty.height - game.difficulty.mines; complete(game, other, 'cleared'); }
      finish(game);
      return { game: game, finished: true, notice: notice || entry.nick + ' hat aufgegeben. ' + other.nick + ' gewinnt.' };
    },
    snapshot: function (game, playerId, notice) {
      var me = player(game, playerId), opponent = game.players.filter(function (entry) { return entry !== me; })[0];
      if (!me) { return { phase: 'idle', notice: notice || 'Keine aktive Partie.' }; }
      return { id: game.id, phase: game.phase, difficulty: game.difficulty, startedAt: game.startedAt, solo: game.solo, result: game.result, me: state(me, true), opponent: opponent ? state(opponent, false) : null, ranking: game.ranking, winner: game.winner, notice: notice || '' };
    },
    getGame: gameFor,
    remove: function (game) { if (game) { game.players.forEach(function (entry) { delete games[entry.id]; }); } },
    activeGameCount: function () { return Object.keys(games).filter(function (entry) { var game = games[entry]; return game.players[0].id === entry && game.phase === 'active'; }).length; },
    difficulty: function (idValue) { return DIFFICULTIES[idValue] || DIFFICULTIES.normal; }
  };
};
