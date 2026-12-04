// Projiziert einen Knuddelcode-Matchzustand in die persönliche Spielansicht.
HOG.game.createKnuddelcodeSnapshot = function (rules) {
  function id(value) { return String(value); }
  function player(game, playerId) { return game.players.filter(function (entry) { return entry.id === id(playerId); })[0] || null; }
  function other(game, playerId) { return game.players.filter(function (entry) { return entry.id !== id(playerId); })[0] || null; }
  function round(game, playerId) { return game.rounds[id(playerId)] || null; }
  function copyGuesses(value) { return value.guesses.map(function (guess) { return { code: guess.code.slice(), feedback: { exact: guess.feedback.exact, colors: guess.feedback.colors } }; }); }
  return function (game, playerId, notice) {
    var me, opponent, ownRound, opponentRound, visibleRound, target, canSet, canGuess;
    if (!game) { return { phase: 'idle', notice: notice || 'Starte eine neue Knuddelcode-Runde.' }; }
    me = player(game, playerId); opponent = other(game, playerId); ownRound = round(game, playerId); opponentRound = round(game, opponent.id); visibleRound = game.computer && game.mode === 'KI rät meinen Code' ? opponentRound : ownRound; target = game.computer ? game.secrets[game.makerId] : game.secrets[opponent.id];
    canSet = game.phase === 'setup' && (!game.computer || game.mode === 'KI rät meinen Code') && game.secrets[id(playerId)] === null;
    canGuess = game.phase === 'active' && !!ownRound && !rules.complete(ownRound) && me && !me.computer && game.mode !== 'KI rät meinen Code';
    return { id: game.id, phase: game.phase, mode: game.mode, colors: rules.colors(), codeLength: rules.codeLength, maxAttempts: rules.maxAttempts, guesses: copyGuesses(visibleRound), remainingAttempts: rules.maxAttempts - visibleRound.guesses.length, opponentAttempts: opponentRound.guesses.length, player: me, opponent: opponent, computer: game.computer, canSetSecret: canSet, canGuess: canGuess, waitingForOpponent: game.phase === 'active' && rules.complete(ownRound) && !rules.complete(opponentRound), opponentReady: game.secrets[opponent.id] !== null, ownSecret: game.secrets[me.id] ? game.secrets[me.id].slice() : null, winner: game.phase === 'finished' ? (game.winner ? (game.winner === id(playerId) ? 'you' : 'opponent') : 'draw') : null, secret: game.phase === 'finished' && target ? target.slice() : null, notice: notice || game.notice };
  };
};
