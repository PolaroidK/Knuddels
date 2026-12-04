// Verwaltet zugautoritativen Zufall, Fortschritt, Routen und den Partieabschluss.
HOG.game.createKnuddelleiterMatch = function (board, random) {
  var games = {}, serial = 0, snapshot = HOG.game.createKnuddelleiterSnapshot(), colours = HOG.core.playerColours.values;
  function id(value) { return String(value); }
  function gameFor(playerId) { return games[id(playerId)] || null; }
  function player(game, playerId) { return game && game.players.filter(function (entry) { return entry.id === id(playerId); })[0] || null; }
  function current(game) { return game.players[game.turnIndex]; }
  function active(game) { return game.players.filter(function (entry) { return entry.active; }); }
  function record(game, type, values) { var event = {}, key; Object.keys(values || {}).forEach(function (name) { event[name] = values[name]; }); event.type = type; event.seq = ++game.eventSeq; game.events.push(event); if (game.events.length > 80) { game.events.shift(); } return event; }
  function result(game, notice, seq) { return { game: game, notice: notice || game.notice, events: game.events.filter(function (entry) { return entry.seq > seq; }) }; }
  function randomStart(list) { return list.slice().sort(function () { return (random || ((HOG.core && HOG.core.random && HOG.core.random.next) || function () { return 0.5; }))() - .5; }); }
  function next(game, prefix) { var offset; for (offset = 1; offset <= game.players.length; offset += 1) { game.turnIndex = (game.turnIndex + 1) % game.players.length; if (current(game).active) { game.phase = 'roll'; game.dice = null; game.notice = (prefix ? prefix + ' ' : '') + current(game).nick + ' ist am Zug.'; record(game, 'turn', { activePlayer: current(game).id, phase: game.phase, notice: game.notice }); return; } } }
  function finish(game, winner, notice) { game.phase = 'finished'; game.winner = winner.id; game.endReason = notice ? 'resign' : 'goal'; game.dice = null; game.turnDeadline = null; game.notice = notice || winner.nick + ' erreicht Feld 100 und gewinnt!'; record(game, 'finish', { winner: winner.id, activePlayer: winner.id, phase: 'finished', notice: game.notice }); }
  function start(players) {
    var used = {}, list, game;
    if (!players || players.length < 2 || players.length > 4 || players.some(function (entry) { return !entry || used[id(entry.id)] || (used[id(entry.id)] = true, gameFor(entry.id)); })) { return { error: 'Es werden zwei bis vier freie Spielende benötigt.' }; }
    list = randomStart(players).map(function (entry, index) { var colour = colours.indexOf(entry.colour) >= 0 && !used['colour:' + entry.colour] ? entry.colour : colours.filter(function (name) { return !used['colour:' + name]; })[0]; used['colour:' + colour] = true; return { id: id(entry.id), nick: String(entry.nick), computer: !!entry.computer, level: entry.level, colour: colour, active: true, position: 0, startOrder: index + 1 }; });
    game = { id: 'leiter-' + (++serial), players: list, turnIndex: 0, phase: 'roll', dice: null, diceHistory: [], lastTransition: null, events: [], eventSeq: 0, winner: null, turnDeadline: null, timeoutEnabled: true, notice: list[0].nick + ' beginnt.' }; list.forEach(function (entry) { games[entry.id] = game; }); record(game, 'turn', { activePlayer: list[0].id, phase: 'roll', notice: game.notice }); return { game: game, notice: game.notice, events: [] };
  }
  function roll(playerId, value, automatic) {
    var game = gameFor(playerId), entry = player(game, playerId), die, raw, route, sequence;
    if (!game || !entry || !entry.active || game.phase !== 'roll' || current(game) !== entry) { return { error: 'Du kannst gerade nicht würfeln.' }; }
    sequence = game.eventSeq; die = value === undefined ? HOG.core.dice.one(random) : value; if (!HOG.core.dice.valid(die, 1)) { return { error: 'Ungültiger Würfelwert.' }; }
    game.dice = die; game.diceHistory.push({ player: entry.id, nick: entry.nick, colour: entry.colour, value: die, seq: game.eventSeq + 1, automatic: !!automatic }); record(game, 'roll', { player: entry.id, activePlayer: entry.id, dice: die, automatic: !!automatic, phase: 'moving', notice: entry.nick + ' würfelt ' + die + '.' });
    raw = entry.position + die;
    if (raw > board.finish) { game.notice = entry.nick + ' würde über Feld 100 hinausziehen und bleibt auf Feld ' + entry.position + '.'; record(game, 'overshoot', { player: entry.id, activePlayer: entry.id, from: entry.position, to: entry.position, notice: game.notice }); next(game, game.notice); return result(game, game.notice, sequence); }
    record(game, 'move', { player: entry.id, activePlayer: entry.id, from: entry.position, to: raw, notice: entry.nick + ' zieht auf Feld ' + raw + '.' }); entry.position = raw; route = board.route(raw);
    if (route) { game.lastTransition = { player: entry.id, nick: entry.nick, from: route.from, to: route.to, type: route.type }; record(game, route.type, { player: entry.id, activePlayer: entry.id, from: route.from, to: route.to, notice: entry.nick + (route.type === 'ladder' ? ' klettert die Leiter hinauf.' : ' rutscht zurück.') }); entry.position = route.to; }
    if (entry.position === board.finish) { finish(game, entry); } else { next(game); }
    return result(game, game.notice, sequence);
  }
  function resign(playerId) {
    var game = gameFor(playerId), entry = player(game, playerId), remaining, sequence;
    if (!game || !entry || !entry.active || game.phase === 'finished') { return { error: 'Keine aktive Partie.' }; }
    sequence = game.eventSeq; entry.active = false; record(game, 'resign', { player: entry.id, activePlayer: current(game).id, notice: entry.nick + ' gibt auf.' }); remaining = active(game);
    if (remaining.length === 1) { finish(game, remaining[0], remaining[0].nick + ' gewinnt, da alle anderen ausgeschieden sind.'); } else if (current(game) === entry) { next(game); } else { game.notice = entry.nick + ' gibt auf.'; }
    return result(game, game.notice, sequence);
  }
  function releasePlayer(playerId) {
    var game = gameFor(playerId), entry = player(game, playerId); if (!entry || entry.active && game.phase !== 'finished') { return false; }
    delete games[id(playerId)];
    if (game.phase === 'finished') { game.players.filter(function (person) { return person.computer; }).forEach(function (person) { if (games[person.id] === game) { delete games[person.id]; } }); }
    return true;
  }
  function remove(game) { if (game) { game.players.forEach(function (entry) { if (games[entry.id] === game) { delete games[entry.id]; } }); } }
  function activeGameCount() { var seen = {}; Object.keys(games).forEach(function (key) { var game = games[key]; if (game.phase !== 'finished') { seen[game.id] = true; } }); return Object.keys(seen).length; }
  return { start: start, roll: roll, timeout: function (playerId) { return roll(playerId, undefined, true); }, resign: resign, snapshot: snapshot, getGame: gameFor, releasePlayer: releasePlayer, remove: remove, activeGameCount: activeGameCount };
};
