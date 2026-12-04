// Serverautoritative Regeln fuer 4-Knuddel-Gewinnt.
HOG.game.createFourKnuddelMatch = function (random) {
  var ROWS = 6, COLUMNS = 7, games = {}, sequence = 0, roll = random || ((HOG.core && HOG.core.random && HOG.core.random.next) || function () { return 0.5; });
  function id(value) { return String(value); }
  function board() {
    var rows = [], row, column;
    for (row = 0; row < ROWS; row += 1) { rows[row] = []; for (column = 0; column < COLUMNS; column += 1) { rows[row][column] = 0; } }
    return rows;
  }
  function gameFor(playerId) { return games[id(playerId)] || null; }
  function player(game, playerId) { var index, key = id(playerId); for (index = 0; game && index < game.players.length; index += 1) { if (game.players[index].id === key) { return game.players[index]; } } return null; }
  function owns(game, playerId) { return !!player(game, playerId); }
  function other(game, playerId) { var index, key = id(playerId); for (index = 0; game && index < game.players.length; index += 1) { if (game.players[index].id !== key) { return game.players[index]; } } return null; }
  function put(game, column, token) {
    var row;
    for (row = ROWS - 1; row >= 0; row -= 1) { if (!game.board[row][column]) { game.board[row][column] = token; return row; } }
    return -1;
  }
  function count(game, row, column, token, dy, dx) {
    var total = 0;
    row += dy; column += dx;
    while (row >= 0 && row < ROWS && column >= 0 && column < COLUMNS && game.board[row][column] === token) { total += 1; row += dy; column += dx; }
    return total;
  }
  function wins(game, row, column, token) {
    return [[0, 1], [1, 0], [1, 1], [1, -1]].some(function (direction) {
      return 1 + count(game, row, column, token, direction[0], direction[1]) + count(game, row, column, token, -direction[0], -direction[1]) >= 4;
    });
  }
  function full(game) { var column; for (column = 0; column < COLUMNS; column += 1) { if (!game.board[0][column]) { return false; } } return true; }
  function colour(value) { return ['red', 'yellow', 'blue', 'green', 'orange', 'purple', 'pink', 'turquoise'].indexOf(value) >= 0 ? value : 'red'; }
  function otherColour(value) { return ['red', 'yellow', 'blue', 'green', 'orange', 'purple', 'pink', 'turquoise'].filter(function (entry) { return entry !== colour(value); })[0]; }
  function tokenFor(value) { return colour(value) === 'red' ? 1 : 2; }
  function level(value) { return value === 'easy' || value === 'medium' || value === 'hard' ? value : 'medium'; }
  function computerNick(value) { return { easy: 'Mika (KI, leicht)', medium: 'Mika (KI, mittel)', hard: 'Mika (KI, schwer)' }[level(value)]; }
  function snapshot(game, playerId, notice) {
    var me = player(game, playerId), opponent = other(game, playerId);
    if (!me) { return { phase: 'idle', notice: notice || 'Wähle einen Spielmodus.' }; }
    return { id: game.id, phase: game.phase, board: game.board, player: me, opponent: opponent, turn: game.turn === me.id ? 'you' : 'opponent', winner: game.winner ? (game.winner === me.id ? 'you' : 'opponent') : null, winning: game.winning || [], turnDeadline: game.turnDeadline || null, notice: notice || '' };
  }
  function newGame(first, second) {
    var game = { id: 'konnekt-' + (++sequence), phase: 'active', board: board(), players: [first, second], turn: first.id, winner: null, winning: [] };
    games[first.id] = game; games[second.id] = game; return game;
  }
  function start(players) {
    var first = players && players[0], second = players && players[1];
    if (!first || !second || gameFor(first.id) || gameFor(second.id)) { return { error: 'Eine Partie konnte nicht gestartet werden.' }; }
    first = { id: id(first.id), nick: String(first.nick), colour: colour(first.colour), token: tokenFor(first.colour), computer: !!first.computer, level: first.computer ? level(first.level) : null };
    second = { id: id(second.id), nick: String(second.nick), colour: colour(second.colour) === first.colour ? otherColour(first.colour) : colour(second.colour), computer: !!second.computer, level: second.computer ? level(second.level) : null };
    second.token = tokenFor(second.colour);
    return { game: newGame(first, second) };
  }
  function winningSlots(game, row, column, token) {
    var directions = [[0, 1], [1, 0], [1, 1], [1, -1]], found = [];
    directions.some(function (direction) {
      var slots = [{ row: row, column: column }], y = row - direction[0], x = column - direction[1];
      while (y >= 0 && y < ROWS && x >= 0 && x < COLUMNS && game.board[y][x] === token) { slots.unshift({ row: y, column: x }); y -= direction[0]; x -= direction[1]; }
      y = row + direction[0]; x = column + direction[1];
      while (y >= 0 && y < ROWS && x >= 0 && x < COLUMNS && game.board[y][x] === token) { slots.push({ row: y, column: x }); y += direction[0]; x += direction[1]; }
      if (slots.length >= 4) { found = slots; return true; }
      return false;
    });
    return found;
  }
  return {
    start: start,
    startComputer: function (user, settings) {
      var options = settings || {}, computerLevel = level(options.level), computer = { id: 'computer-' + (sequence + 1), nick: computerNick(computerLevel), colour: otherColour(user.colour), computer: true, level: computerLevel }, result;
      result = start(roll() < 0.5 ? [computer, user] : [user, computer]);
      if (result.game) { result.game.computerLevel = computerLevel; }
      return result;
    },
    drop: function (playerId, column) {
      var game = gameFor(playerId), me, row;
      if (!owns(game, playerId) || game.phase !== 'active') { return { error: 'Keine aktive Partie.' }; }
      if (game.turn !== id(playerId)) { return { error: 'Du bist gerade nicht am Zug.' }; }
      if (!Number.isInteger(column) || column < 0 || column >= COLUMNS) { return { error: 'Diese Spalte gibt es nicht.' }; }
      me = player(game, playerId); row = put(game, column, me.token);
      if (row < 0) { return { error: 'Diese Spalte ist bereits voll.' }; }
      if (wins(game, row, column, me.token)) { game.phase = 'finished'; game.winner = me.id; game.winning = winningSlots(game, row, column, me.token); return { game: game, notice: me.nick + ' gewinnt mit vier Knuddeln!' }; }
      if (full(game)) { game.phase = 'finished'; game.winning = []; return { game: game, notice: 'Unentschieden – das Feld ist voll.' }; }
      game.turn = other(game, playerId).id; return { game: game, notice: other(game, playerId).nick + ' ist am Zug.' };
    },
    timeout: function (game) {
      var loser;
      if (!game || game.phase !== 'active') { return { error: 'Keine aktive Partie.' }; }
      loser = player(game, game.turn); game.phase = 'finished'; game.winner = other(game, loser.id).id; game.winning = [];
      return { game: game, notice: loser.nick + ' hat die Zugzeit überschritten.' };
    },
    resign: function (playerId, notice) {
      var game = gameFor(playerId), winner;
      if (!game) { return { error: 'Keine aktive Partie.' }; }
      winner = other(game, playerId); game.phase = 'finished'; game.winner = winner.id; game.winning = [];
      return { game: game, notice: notice || 'Aufgegeben – ' + winner.nick + ' gewinnt.' };
    },
    snapshot: snapshot,
    getGame: gameFor,
    remove: function (game) { if (game) { game.players.forEach(function (entry) { delete games[entry.id]; }); } },
    activeGameCount: function () { return Object.keys(games).filter(function (playerId) { return games[playerId].players[0].id === playerId && games[playerId].phase === 'active'; }).length; },
    rows: ROWS,
    columns: COLUMNS
  };
};
