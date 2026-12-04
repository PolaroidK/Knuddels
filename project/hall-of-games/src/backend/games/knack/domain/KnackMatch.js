// Serverautoritativer Runden- und Lebenszustand für Knack.
HOG.game.createKnackMatch = function (random) {
  var games = {}, serial = 0, colours = ['red', 'yellow', 'blue', 'green', 'orange', 'purple', 'pink', 'turquoise'], deck = HOG.game.createKnackDeck(random), scoring = HOG.game.createKnackScoring();
  function key(value) { return String(value); }
  var ownership = HOG.core.createPlayerMatchIndex(games, 'eliminated'), gameFor = ownership.get;
  function player(game, id) { return game && game.players.filter(function (entry) { return entry.id === key(id); })[0]; }
  function active(game) { return game.players.filter(function (entry) { return !entry.eliminated; }); }
  function freeColour(used) { return colours.filter(function (colour) { return used.indexOf(colour) < 0; })[0]; }
  function players(input) { var used = []; return (input || []).map(function (entry, index) { var colour = colours.indexOf(entry.colour) >= 0 && used.indexOf(entry.colour) < 0 ? entry.colour : freeColour(used); used.push(colour); return { id: key(entry.id), nick: String(entry.nick), colour: colour, computer: !!entry.computer, hand: [], lives: 3, swimming: false, eliminated: false, index: index }; }); }
  function refill(game) { if (!game.deck.length && game.discard.length) { game.deck = deck.shuffle(game.discard); game.discard = []; } }
  function take(game, count) { var result = []; while (result.length < count) { refill(game); if (!game.deck.length) { break; } result.push(game.deck.pop()); } return result; }
  function next(game, from) { var list = active(game), index = list.map(function (entry) { return entry.id; }).indexOf(from), offset; for (offset = 1; offset <= list.length; offset += 1) { if (list[(index + offset) % list.length].id !== game.knocker) { return list[(index + offset) % list.length]; } } return list[0]; }
  function lose(player) { if (player.swimming) { player.eliminated = true; return 'scheidet aus'; } player.lives = Math.max(0, player.lives - 1); if (!player.lives) { player.swimming = true; return 'schwimmt'; } return 'verliert ein Leben'; }
  function endRound(game, instant) {
    var list = active(game), values = {}, lowest = 31, losers, winner;
    list.forEach(function (entry) { values[entry.id] = scoring.value(entry.hand); lowest = Math.min(lowest, values[entry.id]); });
    winner = instant && player(game, instant);
    losers = instant ? list.filter(function (entry) { return entry !== winner; }) : list.filter(function (entry) { return values[entry.id] === lowest; });
    losers.forEach(lose); game.phase = active(game).length <= 1 ? 'finished' : 'round-end'; game.winner = game.phase === 'finished' && active(game)[0] ? active(game)[0].id : null;
    game.result = { kind: 'round', participants: list.map(function (entry) { return entry.id; }), values: values, losers: losers.map(function (entry) { return entry.id; }), instant: !!instant, winner: winner && winner.id };
    game.notice = instant ? winner.nick + ' deckt mit 31 sofort auf.' : losers.map(function (entry) { return entry.nick; }).join(' und ') + ' ' + (losers.length === 1 ? 'hat' : 'haben') + ' den niedrigsten Wert.';
  }
  function deal(game, rotate) {
    var list = active(game), start;
    if (rotate) { game.starter = next(game, game.starter || list[0].id).id; }
    game.deck = deck.shuffle(deck.cards()); game.discard = []; list.forEach(function (entry) { entry.hand = take(game, 3); }); game.table = take(game, 3);
    start = player(game, game.starter) || list[0]; game.turn = start.id; game.knocker = null; game.remainingKnockTurns = 0; game.pushes = 0; game.result = null; game.lastAction = null; game.phase = 'active'; game.round += 1; game.notice = start.nick + ' beginnt die Runde.';
    if (scoring.value(start.hand) === 31) { endRound(game, start.id); }
  }
  function action(game, id) { var entry = player(game, id); if (!game || !entry || game.phase !== 'active' || game.turn !== entry.id) { return null; } return entry; }
  function after(game, entry) {
    if (scoring.value(entry.hand) === 31) { endRound(game, entry.id); return; }
    if (game.knocker) { game.remainingKnockTurns -= 1; if (game.remainingKnockTurns <= 0) { endRound(game); return; } }
    game.turn = next(game, entry.id).id;
  }
  function record(game, entry, type) { game.actionSerial = (game.actionSerial || 0) + 1; game.lastAction = { serial: game.actionSerial, actor: entry.id, type: type, notice: game.notice }; }
  function card(cards, id) { return (cards || []).filter(function (entry) { return entry.id === id; })[0]; }
  function replaceTable(game) { game.discard = game.discard.concat(game.table); game.table = take(game, 3); }
  function start(input) {
    var roster = players(input), game;
    if (roster.length < 2 || roster.length > 4 || roster.some(function (entry) { return gameFor(entry.id); })) { return { error: 'Knack benötigt zwei bis vier freie Spielende.' }; }
    game = { id: 'knack-' + (++serial), players: roster, phase: 'active', round: 0, starter: roster[0].id, winner: null }; roster.forEach(function (entry) { games[entry.id] = game; }); deal(game, false); return { game: game, notice: game.notice };
  }
  function swap(id, handId, tableId) { var game = gameFor(id), entry = action(game, id), own, table;
    if (!entry) { return { error: 'Du bist gerade nicht am Zug.' }; } own = card(entry.hand, handId); table = card(game.table, tableId); if (!own || !table) { return { error: 'Wähle eine eigene und eine Tischkarte.' }; }
    entry.hand[entry.hand.indexOf(own)] = table; game.table[game.table.indexOf(table)] = own; game.pushes = 0; game.notice = entry.nick + ' tauscht eine Karte.'; record(game, entry, 'swap'); after(game, entry); return { game: game, notice: game.notice };
  }
  function swapAll(id) { var game = gameFor(id), entry = action(game, id), old; if (!entry) { return { error: 'Du bist gerade nicht am Zug.' }; } old = entry.hand; entry.hand = game.table; game.table = old; game.pushes = 0; game.notice = entry.nick + ' tauscht alle drei Karten.'; record(game, entry, 'all'); after(game, entry); return { game: game, notice: game.notice };
  }
  function push(id) { var game = gameFor(id), entry = action(game, id); if (!entry) { return { error: 'Du bist gerade nicht am Zug.' }; } game.pushes += 1; if (game.pushes >= active(game).length) { replaceTable(game); game.pushes = 0; game.notice = 'Alle haben geschoben – drei neue Tischkarten liegen aus.'; } else { game.notice = entry.nick + ' schiebt.'; } record(game, entry, 'push'); after(game, entry); return { game: game, notice: game.notice };
  }
  function knock(id) { var game = gameFor(id), entry = action(game, id); if (!entry) { return { error: 'Du bist gerade nicht am Zug.' }; } if (game.knocker) { return { error: 'Es wurde bereits geklopft. Du hast noch deinen letzten Zug.' }; } game.knocker = entry.id; game.remainingKnockTurns = active(game).length - 1; game.pushes = 0; game.turn = next(game, entry.id).id; game.notice = entry.nick + ' klopft – alle anderen haben noch genau einen Zug.'; record(game, entry, 'knock'); return { game: game, notice: game.notice };
  }
  function nextRound(id) { var game = gameFor(id); if (!game || game.phase !== 'round-end') { return { error: 'Noch keine neue Runde.' }; } deal(game, true); return { game: game, notice: game.notice };
  }
  function resign(id, notice) { var game = gameFor(id), entry = player(game, id); if (!game || !entry || entry.eliminated) { return { error: 'Keine laufende Partie.' }; } entry.eliminated = true; entry.resigned = true; game.phase = active(game).length <= 1 ? 'finished' : 'round-end'; game.winner = game.phase === 'finished' && active(game)[0] ? active(game)[0].id : null; game.result = { kind: 'resign', actor: entry.id, participants: [], values: {}, losers: [] }; game.notice = notice || entry.nick + ' gibt auf.'; record(game, entry, 'resign'); return { game: game, notice: game.notice }; }
  function snapshot(game, id, notice) { return HOG.game.knackSnapshot(game, key(id), notice, scoring); }
  return { start: start, swap: swap, swapAll: swapAll, push: push, knock: knock, nextRound: nextRound, timeout: push, resign: resign, snapshot: snapshot, getGame: gameFor, remove: ownership.remove, releasePlayer: ownership.release, activeGameCount: ownership.count, scoring: scoring };
};