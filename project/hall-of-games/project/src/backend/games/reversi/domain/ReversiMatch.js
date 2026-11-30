// Hält den serverautoritativen Verlauf einer Knuddelversi-Partie.
HOG.game.createReversiMatch = function (boardRules, computer, colours) {
  var games = {}, sequence = 0;
  function id(value) { return String(value); }
  function computerNick() { return HOG.core.computerNames && HOG.core.computerNames.pick ? HOG.core.computerNames.pick() : 'Othello (KI)'; }
  function get(playerId) { return games[id(playerId)] || null; }
  function finish(game, notice) {
    var playerScore = boardRules.score(game.board, 1), computerScore = boardRules.score(game.board, 2);
    game.phase = 'finished'; game.endReason = 'completed'; game.scores = { player: playerScore, computer: computerScore };
    game.winner = playerScore === computerScore ? 'draw' : playerScore > computerScore ? 'player' : 'computer';
    return { game: game, finished: true, notice: notice || (game.winner === 'draw' ? 'Unentschieden – beide Knuddel haben gleich viele Felder.' : game.winner === 'player' ? game.player.nick + ' gewinnt Knuddelversi!' : 'Der Computer gewinnt diese Partie.') };
  }
  function continueGame(game, nextToken) {
    var nextMoves = boardRules.moves(game.board, nextToken), previous = boardRules.other(nextToken);
    if (nextMoves.length) { game.turn = nextToken; return { game: game, notice: nextToken === 1 ? game.player.nick + ' ist am Zug.' : 'Der Computer überlegt …' }; }
    if (boardRules.moves(game.board, previous).length) { game.turn = previous; return { game: game, notice: nextToken === 1 ? game.player.nick + ' muss passen – der Computer zieht noch einmal.' : 'Der Computer muss passen – du ziehst noch einmal.' }; }
    return finish(game);
  }
  function snapshot(game, notice) {
    var playerScore, computerScore;
    if (!game) { return { phase: 'idle', notice: notice || 'Keine aktive Partie.' }; }
    playerScore = boardRules.score(game.board, 1); computerScore = boardRules.score(game.board, 2);
    return { id: game.id, phase: game.phase, board: game.board, player: { nick: game.player.nick, colour: game.player.colour, score: playerScore }, opponent: { nick: game.computerNick, colour: game.computerColour, score: computerScore }, turn: game.turn === 1 ? 'you' : 'opponent', legalMoves: game.phase === 'active' && game.turn === 1 ? boardRules.moves(game.board, 1) : [], winner: game.winner === 'player' ? 'you' : game.winner === 'computer' ? 'opponent' : game.winner || null, endReason: game.endReason || null, notice: notice || '', moves: game.moves };
  }
  return {
    start: function (player) {
      var playerId = id(player.id), game;
      if (!player || !playerId || get(playerId)) { return { error: 'Es läuft bereits eine Knuddelversi-Partie.' }; }
      game = { id: 'knuddelversi-' + (++sequence), phase: 'active', player: { id: playerId, nick: String(player.nick), colour: colours.valid(player.colour) ? player.colour : 'blue' }, computerNick: computerNick(), computerColour: null, board: boardRules.create(), turn: 1, moves: 0, winner: null, endReason: null, level: HOG.core.aiLevels.normalize(player.level) };
      game.computerColour = colours.computerFor(game.player.colour);
      games[playerId] = game; return { game: game, notice: player.nick + ' beginnt mit ' + colours.label(game.player.colour) + '.' };
    },
    move: function (playerId, row, column) {
      var game = get(playerId), captured;
      if (!game || game.phase !== 'active') { return { error: 'Keine aktive Partie.' }; }
      if (game.turn !== 1) { return { error: 'Der Computer ist gerade am Zug.' }; }
      if (!Number.isInteger(row) || !Number.isInteger(column)) { return { error: 'Dieses Feld ist ungültig.' }; }
      captured = boardRules.apply(game.board, row, column, 1);
      if (!captured) { return { error: 'Dort kannst du keinen Knuddel legen.' }; }
      game.moves += 1; return continueGame(game, 2);
    },
    computerMove: function (game) {
      var move;
      if (!game || game.phase !== 'active' || game.turn !== 2) { return { error: 'Kein Computerzug möglich.' }; }
      move = computer.choose(game.board, 2, game.level);
      if (!move) { return continueGame(game, 1); }
      boardRules.apply(game.board, move.row, move.column, 2); game.moves += 1;
      return continueGame(game, 1);
    },
    resign: function (playerId) { var game = get(playerId); if (!game || game.phase !== 'active') { return { error: 'Keine aktive Partie.' }; } game.phase = 'finished'; game.endReason = 'resigned'; game.winner = 'computer'; game.scores = { player: boardRules.score(game.board, 1), computer: boardRules.score(game.board, 2) }; return { game: game, finished: true, notice: 'Partie aufgegeben.' }; },
    snapshot: snapshot,
    getGame: get,
    remove: function (game) { if (game) { delete games[game.player.id]; } },
    activeGameCount: function () { return Object.keys(games).filter(function (playerId) { return games[playerId].phase === 'active'; }).length; }
  };
};
