// Orchestriert erlaubte Würfe und hält die eigene Partiezuordnung.
HOG.game.createKnuddelgansMatch = function (rules, random) {
  var games = {}, serial = 0, snapshot = HOG.game.createKnuddelgansSnapshot(), colours = HOG.core.playerColours.values;
  function id(value) { return String(value); }
  function player(game, playerId) { return game && game.players.filter(function (entry) { return entry.id === id(playerId); })[0]; }
  function current(game) { return game.players[game.turnIndex]; }
  function record(game, type, values) {
    var event = { type: type, seq: ++game.eventSeq };
    Object.keys(values || {}).forEach(function (key) { event[key] = values[key]; });
    game.events.push(event); if (game.events.length > 100) { game.events.shift(); } return event;
  }
  var turns = HOG.game.createKnuddelgansTurns(rules, record), moves = HOG.game.createKnuddelgansMoves(rules, record, turns);
  function result(game, since) { return { game: game, notice: game.notice, events: game.events.filter(function (entry) { return entry.seq > since; }) }; }
  function start(players) {
    var seen = {}, game, list;
    if (!players || players.length < 2 || players.length > 4 || players.some(function (entry) { return !entry || seen[id(entry.id)] || (seen[id(entry.id)] = true, games[id(entry.id)]); })) { return { error: 'Es werden zwei bis vier freie Spielende benötigt.' }; }
    list = players.map(function (entry) {
      var colour = colours.indexOf(entry.colour) >= 0 && !seen['c:' + entry.colour] ? entry.colour : colours.filter(function (item) { return !seen['c:' + item]; })[0];
      seen['c:' + colour] = true;
      return { id: id(entry.id), nick: String(entry.nick), colour: colour, computer: !!entry.computer, level: entry.level || 'mittel', active: true, position: 0, firstRoll: true, skipTurns: 0 };
    });
    game = { id: 'gans-' + (++serial), players: list, turnIndex: 0, phase: 'roll', dice: null, events: [], eventSeq: 0, winner: null, endReason: null, notice: list[0].nick + ' beginnt.', turnDeadline: null, timeoutEnabled: true };
    list.forEach(function (entry) { games[entry.id] = game; }); record(game, 'turn', { activePlayer: list[0].id, notice: game.notice }); return result(game, game.eventSeq);
  }
  function roll(playerId, value, automatic) {
    var game = games[id(playerId)], entry = player(game, playerId), dice, total, since, special, outcome;
    if (!game || !entry || !entry.active || game.phase !== 'roll' || current(game) !== entry || turns.blocked(entry)) { return { error: 'Du kannst gerade nicht würfeln.' }; }
    dice = Array.isArray(value) ? value : HOG.core.dice.many(2, random);
    if (!HOG.core.dice.valid(dice, 2)) { return { error: 'Es werden zwei Würfel mit eins bis sechs benötigt.' }; }
    since = game.eventSeq; total = dice[0] + dice[1]; game.dice = dice; game.phase = 'moving';
    record(game, 'roll', { player: entry.id, activePlayer: entry.id, dice: dice, total: total, automatic: !!automatic, notice: automatic ? 'Zugzeit abgelaufen: ' + entry.nick + ' würfelt automatisch ' + total + '.' : entry.nick + ' würfelt ' + total + '.' });
    special = entry.firstRoll && total === 9 ? rules.firstRollTarget(dice) : null; entry.firstRoll = false;
    if (special) { moves.move(game, entry, special, 'firstNine', 'Erster Wurf 9: ' + entry.nick + ' springt auf Feld ' + special + '.'); }
    else { moves.bounce(game, entry, total, 'move'); }
    outcome = moves.resolve(game, entry, total);
    if (game.phase !== 'finished' && outcome !== 'again') { turns.next(game); }
    return result(game, since);
  }
  function resign(playerId) {
    var game = games[id(playerId)], entry = player(game, playerId), left, since;
    if (!game || !entry || !entry.active || game.phase === 'finished') { return { error: 'Keine aktive Partie.' }; }
    since = game.eventSeq; entry.active = false; record(game, 'resign', { player: entry.id, activePlayer: current(game).id, notice: entry.nick + ' gibt auf.' });
    left = game.players.filter(function (person) { return person.active; });
    if (left.length === 1) { turns.finish(game, left[0], 'resign'); }
    else if (current(game) === entry || left.every(turns.blocked)) { turns.next(game); }
    return result(game, since);
  }
  function remove(game) { if (game) { game.players.forEach(function (entry) { if (games[entry.id] === game) { delete games[entry.id]; } }); } }
  function release(playerId) {
    var game = games[id(playerId)], entry = player(game, playerId);
    if (!entry || game.phase !== 'finished' && entry.active) { return; }
    delete games[id(playerId)];
    if (game.phase === 'finished') { game.players.filter(function (person) { return person.computer; }).forEach(function (person) { if (games[person.id] === game) { delete games[person.id]; } }); }
  }
  function count() { var seen = {}; return Object.keys(games).filter(function (key) { var game = games[key]; if (game.phase === 'finished' || seen[game.id]) { return false; } seen[game.id] = true; return true; }).length; }
  return { start: start, roll: roll, timeout: function (playerId) { return roll(playerId, null, true); }, resign: resign, snapshot: snapshot, getGame: function (playerId) { return games[id(playerId)] || null; }, releasePlayer: release, remove: remove, activeGameCount: count };
};
