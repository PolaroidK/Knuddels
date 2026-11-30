// Hält Runden, Würfe und die Punktejagd einer serverautoritativen Knuddelpoker-Partie.
HOG.game.createKnuddelpokerMatch = function (random) {
  var rules = HOG.game.createKnuddelpokerRules(), games = {}, sequence = 0, ROUNDS = 7;
  random = random || ((HOG.core && HOG.core.random && HOG.core.random.next) || function () { return 0.5; });
  function id(value) { return String(value); }
  function die() { return HOG.core.dice.one(random); }
  var ownership = HOG.core.createPlayerMatchIndex(games, 'resigned'), gameFor = ownership.get;
  function player(game, playerId) { return game && game.players.filter(function (entry) { return entry.id === id(playerId); })[0]; }
  function active(game) { return game.players.filter(function (entry) { return !entry.resigned; }); }
  function held(input) { var result = []; (Array.isArray(input) ? input : []).forEach(function (index) { if (Number.isInteger(index) && index >= 0 && index < 5 && result.indexOf(index) === -1) { result.push(index); } }); return result; }
  function activeFrom(game, index) { var list = game.players.length, offset, entry; for (offset = 1; offset <= list; offset += 1) { entry = game.players[(index + offset) % list]; if (!entry.resigned && !entry.hand) { return { entry: entry, index: (index + offset) % list }; } } return null; }
  function winnerList(game) { var contenders = active(game).slice().sort(function (left, right) { return rules.compare(right.hand, left.hand); }), best = contenders[0]; return contenders.filter(function (entry) { return rules.compare(entry.hand, best.hand) === 0; }); }
  function finish(game, notice) { game.phase = 'finished'; game.notice = notice; game.ranking = game.players.slice().sort(function (left, right) { return right.total - left.total; }).map(function (entry, index) { return { id: entry.id, nick: entry.nick, total: entry.total, place: index + 1, resigned: !!entry.resigned }; }); }
  function showdown(game) { var winners = winnerList(game), best = winners[0].hand; winners.forEach(function (entry) { entry.total += best.points; }); game.roundResult = { label: best.label, points: best.points, winners: winners.map(function (entry) { return entry.id; }) }; if (game.round >= ROUNDS) { finish(game, 'Die siebte Poker-Runde ist entschieden.'); return { game: game, finished: true, notice: game.notice }; } game.phase = 'round-result'; game.turn = game.players[game.startIndex].resigned ? active(game)[0].id : game.players[game.startIndex].id; game.notice = best.label + ' gewinnt diese Runde mit ' + best.points + ' Punkt' + (best.points === 1 ? '.' : 'en.'); return { game: game, notice: game.notice };
  }
  function start(players) {
    var unique = {}, list = HOG.core.playerColours.assign((players || []).map(function (entry) { return { id: id(entry.id), nick: String(entry.nick), computer: !!entry.computer, colour:entry.colour || entry.options && entry.options.colour, dice: [], held: [], rolls: 0, hand: null, total: 0, resigned: false }; }));
    if (list.length < 2 || list.length > 4 || list.some(function (entry) { if (unique[entry.id] || gameFor(entry.id)) { return true; } unique[entry.id] = true; return false; })) { return { error: 'Knuddelpoker benötigt zwei bis vier freie Spielende.' }; }
    var game = { id: 'knuddelpoker-' + (++sequence), players: list, round: 1, startIndex: 0, turn: list[0].id, phase: 'active', rollToken: 0, roundResult: null, startedAt: Date.now(), notice: list[0].nick + ' eröffnet die erste Runde.' };
    list.forEach(function (entry) { games[entry.id] = game; }); return { game: game, notice: game.notice };
  }
  function roll(playerId, selection) {
    var game = gameFor(playerId), entry = player(game, playerId), keep, next, index;
    if (!game || game.phase !== 'active' || !entry || game.turn !== entry.id) { return { error: 'Du bist gerade nicht am Zug.' }; }
    if (entry.rolls >= 3) { return { error: 'Nach drei Würfen sicherst du deine Pokerhand.' }; }
    keep = held(selection); if (!entry.rolls && keep.length) { return { error: 'Vor dem ersten Wurf kannst du keine Würfel behalten.' }; }
    next = []; for (index = 0; index < 5; index += 1) { next[index] = keep.indexOf(index) !== -1 ? entry.dice[index] : die(); }
    entry.dice = next; entry.held = keep; entry.rolls += 1; game.rollToken += 1; game.notice = entry.nick + ' würfelt (' + entry.rolls + '/3).'; return { game: game, notice: game.notice };
  }
  function bank(playerId) {
    var game = gameFor(playerId), entry = player(game, playerId), next;
    if (!game || game.phase !== 'active' || !entry || game.turn !== entry.id || !entry.rolls) { return { error: 'Würfle zuerst, bevor du deine Hand sicherst.' }; }
    entry.hand = rules.evaluate(entry.dice); entry.held = []; game.notice = entry.nick + ' sichert ' + entry.hand.label + '.'; next = activeFrom(game, game.players.indexOf(entry));
    if (next) { game.turn = next.entry.id; return { game: game, notice: game.notice }; }
    return showdown(game);
  }
  function nextRound(playerId) {
    var game = gameFor(playerId), entry = player(game, playerId), list, index;
    if (!game || game.phase !== 'round-result' || !entry || game.turn !== entry.id) { return { error: 'Die nächste Runde wird von der Startperson eröffnet.' }; }
    game.round += 1; list = active(game); game.startIndex = (game.startIndex + 1) % game.players.length; while (game.players[game.startIndex].resigned) { game.startIndex = (game.startIndex + 1) % game.players.length; }
    list.forEach(function (member) { member.dice = []; member.held = []; member.rolls = 0; member.hand = null; }); index = game.startIndex; game.turn = game.players[index].id; game.phase = 'active'; game.roundResult = null; game.notice = game.players[index].nick + ' eröffnet Runde ' + game.round + '.'; return { game: game, notice: game.notice };
  }
  function resign(playerId, notice) {
    var game = gameFor(playerId), entry = player(game, playerId), remaining, next;
    if (!game || !entry || entry.resigned || game.phase === 'finished') { return { error: 'Keine laufende Knuddelpoker-Partie.' }; }
    entry.resigned = true; remaining = active(game); if (remaining.length < 2) { finish(game, notice || entry.nick + ' gibt auf.'); return { game: game, finished: true, notice: game.notice }; }
    if (game.phase === 'active' && game.turn === entry.id) { next = activeFrom(game, game.players.indexOf(entry)); if (next) { game.turn = next.entry.id; } else { return showdown(game); } }
    if (game.phase === 'round-result' && game.turn === entry.id) { game.turn = remaining[0].id; }
    game.notice = notice || entry.nick + ' gibt auf.'; return { game: game, notice: game.notice };
  }
  function snapshot(game, playerId, notice) {
    var me = player(game, playerId), current = player(game, game && game.turn), preview = current && current.dice.length ? rules.evaluate(current.dice) : null;
    if (!me) { return { phase: 'idle', notice: notice || 'Wähle eine Partie.' }; }
    var personalExit = me.resigned && game.phase !== 'finished';
    return { id: game.id, phase: personalExit ? 'finished' : game.phase, personalExit: personalExit, round: game.round, rounds: ROUNDS, notice: notice || game.notice, player: { id: me.id, nick: me.nick, colour:me.colour }, turn: game.turn === me.id ? 'you' : 'opponent', turnId: game.turn, turnNick: current && current.nick || '', turnColour:current && current.colour || 'red', currentDice: current && current.dice.slice() || [], currentHeld: current && current.held.slice() || [], rolls: current && current.rolls || 0, rollToken: game.rollToken, currentHand: preview, canBank: !personalExit && game.phase === 'active' && game.turn === me.id && !!(current && current.rolls), players: game.players.map(function (entry) { return { id: entry.id, nick: entry.nick, computer: !!entry.computer, colour:entry.colour, total: entry.total, hand: entry.hand, resigned: !!entry.resigned }; }), roundResult: game.roundResult, ranking: game.ranking || null, startedAt: game.startedAt };
  }
  return { start: start, roll: roll, bank: bank, nextRound: nextRound, resign: resign, snapshot: snapshot, getGame: gameFor, remove: ownership.remove, releasePlayer: ownership.release, activeGameCount: ownership.count, rules: rules };
};
