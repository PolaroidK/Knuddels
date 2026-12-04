// Serverautoritative Regeln, Gewinnbedingungen und Sichtprojektion für Knuddelmühle.
HOG.game.createKnuddelmuehleMatch = function () {
  var QUIET_LIMIT = 60, REPEAT_LIMIT = 3, games = {}, sequence = 0, geometry = HOG.game.createKnuddelmuehleGeometry(), snapshot = HOG.game.createKnuddelmuehleSnapshot(geometry);
  function id(value) { return String(value); }
  function gameFor(playerId) { return games[id(playerId)] || null; }
  function player(game, playerId) { return game && game.players.filter(function (entry) { return entry.id === id(playerId); })[0] || null; }
  function other(game, playerId) { return game && game.players.filter(function (entry) { return entry.id !== id(playerId); })[0] || null; }
  function valid(point) { return Number.isInteger(point) && point >= 0 && point < 24; }
  function occupied(game, token) { return game.board.filter(function (value) { return value === token; }).length; }
  function lines(game, token) { return geometry.mills.filter(function (line) { return line.every(function (point) { return game.board[point] === token; }); }); }
  function noMoves(game, entry) { return !entry.toPlace && occupied(game, entry.token) > 3 && !Object.keys(HOG.game.createKnuddelmuehleSnapshot(geometry)(game, entry.id).legal.moves).length; }
  function setFinished(game, winner, reason) { game.phase = 'finished'; game.winner = winner || null; game.reason = reason; game.pending = false; }
  function turn(game, notice) {
    var rival = other(game, game.turn); game.turn = rival.id; game.moves += 1;
    if (!game.players.some(function (entry) { return entry.toPlace; })) { game.quiet += 1; repeat(game); if (game.repeats[position(game)] >= REPEAT_LIMIT) { setFinished(game, null, 'Dreifache Stellungswiederholung'); } else if (game.quiet >= QUIET_LIMIT) { setFinished(game, null, '60 Halbzüge ohne Entfernen'); } }
    if (game.phase === 'active' && noMoves(game, rival)) { setFinished(game, other(game, rival.id).id, rival.nick + ' kann nicht ziehen'); }
    game.notice = game.phase === 'finished' ? (game.winner ? player(game, game.winner).nick + ' gewinnt – ' + game.reason + '.' : 'Remis – ' + game.reason + '.') : notice || rival.nick + ' ist am Zug.';
  }
  function position(game) { return game.board.join('') + '|' + game.turn; }
  function repeat(game) { var key = position(game); game.repeats[key] = (game.repeats[key] || 0) + 1; }
  function action(game, entry, from, to, type) {
    var isMill;
    if (game.turn !== entry.id || game.pending) { return { error: game.pending ? 'Entferne zuerst einen gegnerischen Knuddel.' : 'Du bist gerade nicht am Zug.' }; }
    if (!valid(to) || game.board[to]) { return { error: 'Dieser Punkt ist nicht verfügbar.' }; }
    if (type === 'place') { if (!entry.toPlace) { return { error: 'Du musst jetzt einen Knuddel ziehen.' }; } game.board[to] = entry.token; entry.toPlace -= 1; }
    else { if (entry.toPlace) { return { error: 'Während der Setzphase darfst du noch nicht ziehen.' }; } if (!valid(from) || game.board[from] !== entry.token) { return { error: 'Diesen Knuddel kannst du nicht ziehen.' }; } if (occupied(game, entry.token) !== 3 && geometry.neighbours[from].indexOf(to) === -1) { return { error: 'Du darfst nur auf einen Nachbarpunkt ziehen.' }; } game.board[from] = 0; game.board[to] = entry.token; }
    game.last = { type: type, from: type === 'place' ? null : from, to: to, removed: null, mill: false }; isMill = lines(game, entry.token).some(function (line) { return line.indexOf(to) !== -1; });
    if (isMill) { game.pending = true; game.last.mill = true; game.notice = entry.nick + ' hat eine Mühle geschlossen und darf einen Knuddel entfernen.'; return { game: game, notice: game.notice, mill: true }; }
    turn(game); return { game: game, notice: game.notice, finished: game.phase === 'finished' };
  }
  function start(players) {
    var first = players && players[0], second = players && players[1], game, colours = ['red', 'yellow', 'blue', 'green', 'orange', 'purple', 'pink', 'turquoise'];
    if (!first || !second || gameFor(first.id) || gameFor(second.id)) { return { error: 'Diese Partie konnte nicht gestartet werden.' }; }
    first = { id: id(first.id), nick: String(first.nick), token: 1, colour: colours.indexOf(first.colour) === -1 ? 'red' : first.colour, computer: !!first.computer, toPlace: 9 };
    second = { id: id(second.id), nick: String(second.nick), token: 2, colour: colours.indexOf(second.colour) === -1 || second.colour === first.colour ? colours.filter(function (colour) { return colour !== first.colour; })[0] : second.colour, computer: !!second.computer, toPlace: 9 };
    game = { id: 'muehle-' + (++sequence), phase: 'active', players: [first, second], board: (function () { var result = [], point; for (point = 0; point < 24; point += 1) { result[point] = 0; } return result; }()), geometry: geometry, turn: first.id, pending: false, moves: 0, quiet: 0, repeats: {}, winner: null, reason: null, last: null, notice: first.nick + ' beginnt.' };
    games[first.id] = game; games[second.id] = game; return { game: game, notice: game.notice };
  }
  return { start: start, place: function (playerId, point) { var game = gameFor(playerId), entry = player(game, playerId); return !game || !entry || game.phase !== 'active' ? { error: 'Keine aktive Partie.' } : action(game, entry, null, point, 'place'); }, move: function (playerId, from, to) { var game = gameFor(playerId), entry = player(game, playerId); return !game || !entry || game.phase !== 'active' ? { error: 'Keine aktive Partie.' } : action(game, entry, from, to, 'move'); }, capture: function (playerId, point) { var game = gameFor(playerId), me = player(game, playerId), rival, legal, result; if (!game || !me || game.phase !== 'active') { return { error: 'Keine aktive Partie.' }; } if (game.turn !== me.id || !game.pending) { return { error: 'Du darfst gerade keinen Knuddel entfernen.' }; } rival = other(game, playerId); legal = snapshot(game, playerId).legal.points; if (!valid(point) || legal.indexOf(point) === -1) { return { error: 'Diesen Knuddel darfst du nicht entfernen.' }; } game.board[point] = 0; game.pending = false; game.last.removed = point; game.quiet = 0; game.repeats = {}; if (rival.toPlace + occupied(game, rival.token) < 3) { setFinished(game, me.id, rival.nick + ' hat weniger als drei Knuddel'); game.notice = me.nick + ' gewinnt – ' + game.reason + '.'; result = { game: game, notice: game.notice, finished: true }; } else { turn(game); result = { game: game, notice: game.notice, finished: game.phase === 'finished' }; } return result; }, timeout: function (game) { var loser; if (!game || game.phase !== 'active') { return { error: 'Keine aktive Partie.' }; } loser = player(game, game.turn); setFinished(game, other(game, loser.id).id, loser.nick + ' hat die Zugzeit überschritten'); game.notice = other(game, loser.id).nick + ' gewinnt – ' + game.reason + '.'; return { game: game, notice: game.notice, finished: true }; }, resign: function (playerId, notice) { var game = gameFor(playerId), rival; if (!game || game.phase !== 'active') { return { error: 'Keine aktive Partie.' }; } rival = other(game, playerId); setFinished(game, rival.id, notice || player(game, playerId).nick + ' gibt auf'); game.notice = rival.nick + ' gewinnt – ' + game.reason + '.'; return { game: game, notice: game.notice, finished: true }; }, snapshot: snapshot, getGame: gameFor, geometry: geometry, remove: function (game) { if (game) { game.players.forEach(function (entry) { delete games[entry.id]; }); } }, activeGameCount: function () { return Object.keys(games).filter(function (key) { return games[key].players[0].id === key && games[key].phase === 'active'; }).length; }, QUIET_LIMIT: QUIET_LIMIT, REPEAT_LIMIT: REPEAT_LIMIT };
};
