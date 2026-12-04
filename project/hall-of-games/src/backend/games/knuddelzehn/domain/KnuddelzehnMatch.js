// Hält den serverautoritativen Risiko-Topf einer Knuddelzehn-Partie.
HOG.game.createKnuddelzehnMatch = function (random) {
  var rules = HOG.game.createKnuddelzehnRules(), games = {}, sequence = 0, TARGET = 10000;
  random = random || ((HOG.core && HOG.core.random && HOG.core.random.next) || function () { return 0.5; });
  function id(value) { return String(value); }
  function die() { return HOG.core.dice.one(random); }
  var ownership = HOG.core.createPlayerMatchIndex(games, 'resigned'), gameFor = ownership.get;
  function player(game, playerId) { return game && game.players.filter(function (entry) { return entry.id === id(playerId); })[0]; }
  function active(game) { return game.players.filter(function (entry) { return !entry.resigned; }); }
  function nextPlayer(game, from) { var index, offset, entry; for (offset = 1; offset <= game.players.length; offset += 1) { index = (from + offset) % game.players.length; entry = game.players[index]; if (!entry.resigned) { return entry; } } return null; }
  function resetTurn(entry) { entry.dice = []; entry.securedDice = []; entry.pot = 0; entry.diceCount = 6; }
  function rollDice(entry) { var values = [], index; for (index = 0; index < entry.diceCount; index += 1) { values.push(die()); } entry.dice = values; }
  function finish(game, notice) {
    game.phase = 'finished'; game.notice = notice;
    game.ranking = game.players.slice().sort(function (left, right) { return Number(left.resigned) - Number(right.resigned) || right.total - left.total; }).map(function (entry, index) { return { id: entry.id, nick: entry.nick, total: entry.total, place: index + 1, resigned: !!entry.resigned }; });
    var eligible = game.ranking.filter(function (entry) { return !entry.resigned; });
    game.winner = eligible.length && (!eligible[1] || eligible[0].total > eligible[1].total) ? eligible[0].id : null;
    game.finishReason = game.players.some(function (entry) { return entry.resigned; }) && eligible.length < 2 ? 'resigned' : 'target';
  }
  function changeTurn(game, entry, notice) { var next = nextPlayer(game, game.players.indexOf(entry)); resetTurn(entry); if (!next) { finish(game, notice); return { game: game, finished: true, notice: notice }; } game.turn = next.id; game.notice = notice + ' ' + next.nick + ' ist am Zug.'; return { game: game, notice: game.notice }; }
  function roll(game, entry) { rollDice(entry); game.rollToken += 1; game.lastRoll = { token: game.rollToken, playerId: entry.id, colour: entry.colour, values: entry.dice.slice(), securedDice: entry.securedDice.slice(), pot: entry.pot, diceCount: entry.diceCount }; if (!rules.hasScore(entry.dice)) { return changeTurn(game, entry, 'Knuddelzehn! ' + entry.nick + ' verliert ' + entry.pot + ' Risikopunkte.'); } game.notice = entry.nick + ' würfelt ' + entry.dice.length + ' Würfel.'; return { game: game, notice: game.notice }; }
  function start(players) {
    var unique = {}, list = HOG.core.playerColours.assign((players || []).map(function (entry) { return { id: id(entry.id), nick: String(entry.nick), computer: !!entry.computer, colour:entry.colour || entry.options && entry.options.colour, dice: [], securedDice: [], diceCount: 6, pot: 0, total: 0, resigned: false }; }));
    if (list.length < 2 || list.length > 4 || list.some(function (entry) { if (unique[entry.id] || gameFor(entry.id)) { return true; } unique[entry.id] = true; return false; })) { return { error: 'Knuddelzehn benötigt zwei bis vier freie Spielende.' }; }
    var game = { id: 'knuddelzehn-' + (++sequence), players: list, turn: list[0].id, phase: 'active', rollToken: 0, startedAt: Date.now(), notice: list[0].nick + ' eröffnet die Jagd auf 10.000 Punkte.' };
    list.forEach(function (entry) { games[entry.id] = game; }); return { game: game, notice: game.notice };
  }
  function beginRoll(playerId) { var game = gameFor(playerId), entry = player(game, playerId); if (!game || game.phase !== 'active' || !entry || game.turn !== entry.id || entry.dice.length) { return { error: 'Du kannst jetzt nicht würfeln.' }; } return roll(game, entry); }
  function continueRisk(playerId, indexes) {
    var game = gameFor(playerId), entry = player(game, playerId), chosen, remaining;
    if (!game || game.phase !== 'active' || !entry || game.turn !== entry.id || !entry.dice.length) { return { error: 'Würfle zuerst.' }; }
    chosen = rules.selection(entry.dice, indexes); if (!chosen.valid) { return { error: 'Wähle nur eine gültige Punkte-Kombination.' }; }
    entry.securedDice = entry.securedDice.concat(chosen.indexes.map(function (index) { return entry.dice[index]; })); entry.pot += chosen.points; remaining = entry.dice.length - chosen.indexes.length; entry.dice = []; entry.diceCount = remaining || 6; return roll(game, entry);
  }
  function bank(playerId, indexes) {
    var game = gameFor(playerId), entry = player(game, playerId), chosen;
    if (!game || game.phase !== 'active' || !entry || game.turn !== entry.id || !entry.dice.length) { return { error: 'Würfle zuerst.' }; }
    chosen = rules.selection(entry.dice, indexes); if (!chosen.valid) { return { error: 'Wähle eine gültige Kombination zum Absichern.' }; }
    entry.pot += chosen.points; entry.total += entry.pot;
    if (entry.total >= TARGET) { finish(game, entry.nick + ' erreicht ' + entry.total + ' Punkte und gewinnt Knuddelzehn!'); return { game: game, finished: true, notice: game.notice }; }
    return changeTurn(game, entry, entry.nick + ' sichert ' + entry.pot + ' Punkte.');
  }
  function resign(playerId, notice) { var game = gameFor(playerId), entry = player(game, playerId), remaining, result; if (!game || !entry || entry.resigned || game.phase === 'finished') { return { error: 'Keine laufende Knuddelzehn-Partie.' }; } entry.resigned = true; remaining = active(game); if (remaining.length < 2) { finish(game, notice || entry.nick + ' gibt auf.'); return { game: game, finished: true, notice: game.notice }; } if (game.turn === entry.id) { result = changeTurn(game, entry, notice || entry.nick + ' gibt auf.'); return result; } game.notice = notice || entry.nick + ' gibt auf.'; return { game: game, notice: game.notice }; }
  return { start: start, beginRoll: beginRoll, continueRisk: continueRisk, bank: bank, resign: resign, snapshot: HOG.game.knuddelzehnSnapshot, getGame: gameFor, remove: ownership.remove, releasePlayer: ownership.release, activeGameCount: ownership.count, rules: rules };
};
