// Hält eine serverautoritative Knuffeln-Partie für zwei bis vier Personen.
HOG.game.createKnuffelnMatch = function (random) {
  var rules = HOG.game.createKnuffelnRules(), games = {}, sequence = 0;
  random = random || ((HOG.core && HOG.core.random && HOG.core.random.next) || function () { return 0.5; });
  function id(value) { return String(value); }
  function card() { var values = {}; rules.categories.forEach(function (category) { values[category.id] = null; }); return values; }
  function die() { return HOG.core.dice.one(random); }
  function gameFor(playerId) { return games[id(playerId)] || null; }
  function player(game, playerId) { return game.players.filter(function (entry) { return entry.id === id(playerId); })[0]; }
  function openPlayers(game) { return game.players.filter(function (entry) { return !entry.resigned && !entry.complete; }); }
  function held(input) { var result = [], valid = Array.isArray(input) ? input : []; valid.forEach(function (index) { if (Number.isInteger(index) && index >= 0 && index < 5 && result.indexOf(index) === -1) { result.push(index); } }); return result; }
  function complete(entry) { return rules.categories.every(function (category) { return entry.card[category.id] !== null; }); }
  function result(entry) { return rules.result(entry.card); }
  function finish(game) { game.phase = 'finished'; game.ranking = game.players.slice().sort(function (left, right) { return result(right).total - result(left).total; }).map(function (entry, index) { return { id: entry.id, nick: entry.nick, total: result(entry).total, place: index + 1, resigned: !!entry.resigned }; }); }
  function nextTurn(game) { var index, count = game.players.length, candidate; for (index = 1; index <= count; index += 1) { candidate = game.players[(game.turnIndex + index) % count]; if (!candidate.resigned && !candidate.complete) { game.turnIndex = (game.turnIndex + index) % count; game.turn = candidate.id; return candidate; } } finish(game); return null; }
  function start(players) {
    var list = HOG.core.playerColours.assign((players || []).map(function (entry) { return { id: id(entry.id), nick: String(entry.nick), computer: !!entry.computer, level: entry.level || 'Mittel', colour: entry.colour || entry.options && entry.options.colour, card: card(), resigned: false, complete: false }; })), unique = {};
    if (list.length < 2 || list.length > 4 || list.some(function (entry) { if (unique[entry.id] || gameFor(entry.id)) { return true; } unique[entry.id] = true; return false; })) { return { error: 'Knuffeln benötigt zwei bis vier freie Spieler.' }; }
    var game = { id: 'knuffeln-' + (++sequence), players: list, turnIndex: 0, turn: list[0].id, dice: [], held: [], rolls: 0, phase: 'active', startedAt: Date.now() };
    list.forEach(function (entry) { games[entry.id] = game; }); return { game: game, notice: list[0].nick + ' beginnt.' };
  }
  function roll(playerId, selected) {
    var game = gameFor(playerId), keep, next, index;
    if (!game || game.phase !== 'active') { return { error: 'Keine aktive Knuffeln-Partie.' }; }
    if (game.turn !== id(playerId)) { return { error: 'Du bist gerade nicht am Zug.' }; }
    if (game.rolls >= 3) { return { error: 'Du hast in dieser Runde bereits dreimal gewürfelt.' }; }
    keep = held(selected); if (!game.rolls && keep.length) { return { error: 'Vor dem ersten Wurf kannst du keine Würfel behalten.' }; }
    next = []; for (index = 0; index < 5; index += 1) { next[index] = keep.indexOf(index) !== -1 ? game.dice[index] : die(); }
    game.dice = next; game.held = keep; game.rolls += 1; return { game: game, notice: game.rolls === 3 ? 'Dritter Wurf – wähle jetzt ein Wertungsfeld.' : 'Markiere Würfel zum Behalten oder würfle noch einmal.' };
  }
  function score(playerId, categoryId) {
    var game = gameFor(playerId), me, category, value, next;
    if (!game || game.phase !== 'active') { return { error: 'Keine aktive Knuffeln-Partie.' }; }
    if (game.turn !== id(playerId)) { return { error: 'Du bist gerade nicht am Zug.' }; }
    if (!game.rolls) { return { error: 'Würfle zuerst die fünf Würfel.' }; }
    me = player(game, playerId); category = rules.categories.filter(function (entry) { return entry.id === categoryId; })[0];
    if (!category || me.card[category.id] !== null) { return { error: 'Dieses Wertungsfeld ist nicht verfügbar.' }; }
    value = rules.score(category.id, game.dice); me.card[category.id] = value; me.complete = complete(me); game.dice = []; game.held = []; game.rolls = 0; next = nextTurn(game);
    if (!next) { return { game: game, finished: true, notice: 'Alle Wertungsblöcke sind gefüllt.' }; }
    return { game: game, notice: category.label + ': ' + value + ' Punkte. ' + next.nick + ' ist am Zug.' };
  }
  function resign(playerId, notice) {
    var game = gameFor(playerId), me, active, next;
    if (!game || game.phase !== 'active') { return { error: 'Keine aktive Knuffeln-Partie.' }; }
    me = player(game, playerId); if (!me || me.resigned) { return { error: 'Du bist nicht mehr in dieser Partie.' }; }
    me.resigned = true; me.complete = true; active = openPlayers(game); game.dice = []; game.held = []; game.rolls = 0;
    if (active.length < 2) { finish(game); return { game: game, finished: true, notice: notice || 'Die Partie endet, weil nicht genug Spieler übrig sind.' }; }
    if (game.turn === me.id) { next = nextTurn(game); return { game: game, finished: !next, notice: notice || (next ? next.nick + ' ist am Zug.' : 'Partie beendet.') }; }
    return { game: game, notice: notice || me.nick + ' hat die Partie verlassen.' };
  }
  function snapshot(game, playerId, notice) {
    var me = player(game, playerId), candidates = {}, current = game.turn === id(playerId), overview;
    if (!me) { return { phase: 'idle', notice: notice || 'Wähle eine Partie.' }; }
    if (current && game.rolls) { rules.categories.forEach(function (category) { if (me.card[category.id] === null) { candidates[category.id] = rules.score(category.id, game.dice); } }); }
    overview = game.players.map(function (entry) { return { id: entry.id, nick: entry.nick, computer: !!entry.computer, colour:entry.colour, card: entry.card, result: result(entry), resigned: !!entry.resigned, complete: !!entry.complete }; });
    return { id: game.id, phase: game.phase, player: { id: me.id, nick: me.nick, colour:me.colour }, players: overview, turn: current ? 'you' : 'opponent', turnId: game.turn, turnNick: (player(game, game.turn) || {}).nick || '', turnColour:(player(game, game.turn) || {}).colour || 'red', dice: game.dice.slice(), held: game.held.slice(), rolls: game.rolls, card: me.card, categories: rules.categories, candidates: candidates, result: result(me), ranking: game.ranking || null, notice: notice || '', startedAt: game.startedAt };
  }
  return { start: start, roll: roll, score: score, resign: resign, snapshot: snapshot, getGame: gameFor, remove: function (game) { if (game) { game.players.forEach(function (entry) { delete games[entry.id]; }); } }, activeGameCount: function () { return Object.keys(games).filter(function (playerId) { var game = games[playerId]; return game.players[0].id === playerId && game.phase === 'active'; }).length; } };
};
