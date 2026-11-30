// Verwaltet Draft, Würfe und Zielwertung vollständig serverautorativ.
HOG.game.createKnuddelrennenMatch = function (rules, random) {
  var games = {}, serial = 0, colours = HOG.core.playerColours.values, snapshot = HOG.game.createKnuddelrennenSnapshot(rules);
  function id(value) { return String(value); }
  function player(game, value) { return game && game.players.filter(function (entry) { return entry.id === id(value); })[0]; }
  function current(game) { return game.players[game.turnIndex]; }
  function record(game, type, values) { var event = { type: type, seq: ++game.eventSeq }; Object.keys(values || {}).forEach(function (key) { event[key] = values[key]; }); game.events.push(event); if (game.events.length > 80) { game.events.shift(); } return event; }
  function result(game, notice, since) { return { game: game, notice: notice || game.notice, events: game.events.filter(function (entry) { return entry.seq > since; }) }; }
  function advance(game) { do { game.turnIndex = (game.turnIndex + 1) % game.players.length; } while (!current(game).active); }
  function next(game) { advance(game); game.dice = null; game.phase = 'roll'; game.notice = current(game).nick + ' würfelt zwei Würfel.'; record(game, 'turn', { activePlayer: current(game).id, notice: game.notice }); }
  function nextDraft(game) { advance(game); game.notice = current(game).nick + ' wählt eine Rennbahn.'; record(game, 'draft', { activePlayer: current(game).id, notice: game.notice }); }
  function beginRace(game) { game.phase = 'roll'; game.turnIndex = game.players.map(function (entry) { return entry.active; }).indexOf(true); game.notice = current(game).nick + ' eröffnet das Rennen.'; record(game, 'turn', { activePlayer: current(game).id, notice: game.notice }); }
  function dice(value) { var pair = Array.isArray(value) ? value : HOG.core.dice.many(2, random); return HOG.core.dice.valid(pair, 2) ? pair : null; }
  function finish(game, entry) { game.phase = 'finished'; game.winner = entry.id; game.notice = entry.nick + ' gewinnt Knuddelrennen!'; record(game, 'finish', { player: entry.id, activePlayer: entry.id, winner: entry.id, lane: entry.lane, notice: game.notice }); }
  function start(players) {
    var seen = {}, list, game;
    if (!players || players.length < 2 || players.length > 4 || players.some(function (entry) { return !entry || seen[id(entry.id)] || (seen[id(entry.id)] = true, games[id(entry.id)]); })) { return { error: 'Es werden zwei bis vier freie Spielende benötigt.' }; }
    list = players.map(function (entry, index) { var colour = colours.indexOf(entry.colour) >= 0 && !seen['colour:' + entry.colour] ? entry.colour : colours[index]; seen['colour:' + colour] = true; return { id: id(entry.id), nick: String(entry.nick), colour: colour, computer: !!entry.computer, level: entry.level || 'mittel', active: true, lane: null, position: 0 }; });
    game = { id: 'rennen-' + (++serial), players: list, lanes: {}, turnIndex: 0, phase: 'draft', dice: null, events: [], eventSeq: 0, winner: null, notice: list[0].nick + ' wählt zuerst eine Rennbahn.', turnDeadline: null, timeoutEnabled: true }; list.forEach(function (entry) { games[entry.id] = game; }); record(game, 'draft', { activePlayer: list[0].id, notice: game.notice }); return { game: game, notice: game.notice, events: [] };
  }
  function chooseLane(playerId, sum) {
    var game = games[id(playerId)], entry = player(game, playerId), lane = Number(sum), since;
    if (!game || !entry || game.phase !== 'draft' || current(game) !== entry || !rules.length(lane) || game.lanes[lane]) { return { error: 'Diese Rennbahn ist nicht verfügbar.' }; }
    since = game.eventSeq; entry.lane = lane; game.lanes[lane] = entry.id; record(game, 'draftPick', { player: entry.id, activePlayer: entry.id, lane: lane, notice: entry.nick + ' setzt auf die Bahn ' + lane + '.' });
    if (game.players.filter(function (item) { return item.active; }).every(function (item) { return item.lane; })) { beginRace(game); } else { nextDraft(game); }
    return result(game, game.notice, since);
  }
  function roll(playerId, value) {
    var game = games[id(playerId)], entry = player(game, playerId), pair, sum, since;
    if (!game || !entry || !entry.active || game.phase !== 'roll' || current(game) !== entry) { return { error: 'Du kannst gerade nicht würfeln.' }; }
    pair = dice(value); if (!pair) { return { error: 'Es werden zwei Würfel mit eins bis sechs benötigt.' }; }
    since = game.eventSeq; sum = pair[0] + pair[1]; game.dice = pair; record(game, 'roll', { player: entry.id, activePlayer: entry.id, dice: pair, total: sum, notice: entry.nick + ' würfelt ' + sum + '.' });
    if (entry.lane === sum) { entry.position += 1; record(game, 'move', { player: entry.id, activePlayer: entry.id, lane: sum, from: entry.position - 1, to: entry.position, notice: entry.nick + ' rückt auf Bahn ' + sum + ' vor.' }); if (rules.isComplete(entry)) { finish(game, entry); return result(game, game.notice, since); } } else { record(game, 'miss', { player: entry.id, activePlayer: entry.id, lane: sum, notice: 'Fehlwurf: ' + sum + ' statt der eigenen Bahn ' + entry.lane + '.' }); }
    next(game); return result(game, game.notice, since);
  }
  function resign(playerId) { var game = games[id(playerId)], entry = player(game, playerId), since, left; if (!game || !entry || !entry.active || game.phase === 'finished') { return { error: 'Keine aktive Partie.' }; } since = game.eventSeq; entry.active = false; record(game, 'resign', { player: entry.id, activePlayer: current(game).id, notice: entry.nick + ' gibt auf.' }); left = game.players.filter(function (item) { return item.active; }); if (left.length === 1) { finish(game, left[0]); } else if (current(game) === entry) { if (game.phase === 'draft') { nextDraft(game); } else { next(game); } } return result(game, game.notice, since); }
  return { start: start, chooseLane: chooseLane, roll: roll, resign: resign, snapshot: snapshot, getGame: function (playerId) { return games[id(playerId)] || null; }, remove: function (game) { if (game) { game.players.forEach(function (entry) { if (games[entry.id] === game) { delete games[entry.id]; } }); } }, releasePlayer: function (playerId) { var game = games[id(playerId)], entry = player(game, playerId); if (entry && (game.phase === 'finished' || !entry.active)) { delete games[id(playerId)]; if (game.phase === 'finished') { game.players.filter(function (item) { return item.computer; }).forEach(function (item) { if (games[item.id] === game) { delete games[item.id]; } }); } } }, activeGameCount: function () { var seen = {}; return Object.keys(games).filter(function (key) { var game = games[key]; if (game.phase === 'finished' || seen[game.id]) { return false; } seen[game.id] = true; return true; }).length; } };
};
