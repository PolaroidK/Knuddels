// Serverautoritative Regeln fuer Knuddelmory; verdeckte Motive verlassen diese Datei nie.
HOG.game.createKnuddelmoryMatch = function (random) {
  var MOTIFS = (HOG.game.knuddelmoryMotifs || []).slice(), games = {}, sequence = 0, rand = random || ((HOG.core && HOG.core.random && HOG.core.random.next) || function () { return 0.5; });
  function id(value) { return String(value); }
  function find(game, playerId) { return (game.players || []).filter(function (entry) { return entry.id === id(playerId); })[0]; }
  function other(game, playerId) { return (game.players || []).filter(function (entry) { return entry.id !== id(playerId); })[0]; }
  function shuffle(items) { var copy = items.slice(), index, swap; for (index = copy.length - 1; index > 0; index -= 1) { swap = Math.floor(rand() * (index + 1)); var value = copy[index]; copy[index] = copy[swap]; copy[swap] = value; } return copy; }
  function layout(size) { var pairs = size === 'small' ? 8 : size === 'large' ? 24 : 16, selected = shuffle(MOTIFS).slice(0, pairs); return shuffle(selected.concat(selected)); }
  function gameFor(playerId) { return games[id(playerId)] || null; }
  function cardView(card) { return { index: card.index, state: card.state, motif: card.state === 'back' ? null : card.motif }; }
  function elapsed(game) { return Math.max(0, Math.floor(((game.finishedAt || Date.now()) - game.startedAt) / 1000)); }
  function snapshot(game, playerId, notice) {
    var me = find(game, playerId), rival = other(game, playerId), player, view;
    if (!me) { return { phase: 'idle', notice: notice || 'Wähle eine Partie.' }; }
    player = { nick: me.nick, score: me.score }; view = { id: game.id, phase: game.phase, size: game.size, cards: game.cards.map(cardView), player: player, opponent: game.solo ? null : { nick: rival.nick, score: rival.score, computer: !!rival.computer }, turn: game.turn === me.id ? 'you' : 'opponent', turnDeadline: game.turnDeadline || null, notice: notice || '' };
    if (game.solo) { player.moves = game.moves; view.solo = true; view.startedAt = game.startedAt; view.seconds = game.result ? game.result.seconds : elapsed(game); view.result = game.result; view.abandoned = game.abandoned === true; } else { view.winner = game.winner ? game.winner === me.id ? 'you' : 'opponent' : null; view.draw = game.finishedDraw === true; } return view;
  }
  function finishIfDone(game) {
    var allWon = game.cards.every(function (card) { return card.state === 'won'; }), first, second;
    if (!allWon) { return false; }
    if (game.solo) { game.phase = 'finished'; game.finishedAt = Date.now(); game.result = { moves: game.moves, seconds: elapsed(game) }; return true; }
    first = game.players[0]; second = game.players[1]; game.phase = 'finished'; game.finishedDraw = first.score === second.score; game.winner = game.finishedDraw ? null : first.score > second.score ? first.id : second.id; return true;
  }
  function start(players, size) {
    var first = players && players[0], second = players && players[1], motifs, game;
    if (!first || gameFor(first.id) || (second && gameFor(second.id))) { return { error: 'Eine Partie konnte nicht gestartet werden.' }; }
    motifs = layout(size); game = { id: 'memory-' + (++sequence), size: size === 'small' || size === 'large' ? size : 'normal', phase: 'active', turn: id(first.id), winner: null, finishedDraw: false, solo: !second, moves: 0, startedAt: Date.now(), result: null, abandoned: false, open: [], timeoutStreak: null, players: [{ id: id(first.id), nick: String(first.nick), score: 0, computer: !!first.computer }].concat(second ? [{ id: id(second.id), nick: String(second.nick), score: 0, computer: !!second.computer }] : []), cards: motifs.map(function (motif, index) { return { index: index, motif: motif, state: 'back' }; }) };
    game.players.forEach(function (entry) { games[entry.id] = game; }); return { game: game };
  }
  function flip(playerId, index) {
    var game = gameFor(playerId), card, me, match;
    if (!game || game.phase !== 'active') { return { error: 'Keine aktive Partie.' }; }
    if (game.turn !== id(playerId)) { return { error: 'Du bist gerade nicht am Zug.' }; }
    if (!Number.isInteger(index) || index < 0 || index >= game.cards.length) { return { error: 'Diese Karte gibt es nicht.' }; }
    card = game.cards[index]; if (card.state !== 'back' || game.open.length >= 2) { return { error: 'Diese Karte kann gerade nicht aufgedeckt werden.' }; }
    card.state = 'open'; game.open.push(index); if (game.timeoutStreak === id(playerId)) { game.timeoutStreak = null; } me = find(game, playerId);
    if (game.open.length < 2) { return { game: game, notice: me.nick + ' deckt eine Karte auf.' }; }
    if (game.solo) { game.moves += 1; } match = game.cards[game.open[0]].motif === game.cards[game.open[1]].motif;
    if (!match) { game.phase = 'resolving'; return { game: game, resolving: true, notice: 'Kein Treffer – die Karten drehen sich zurück.' }; }
    game.open.forEach(function (openIndex) { game.cards[openIndex].state = 'won'; }); game.open = []; me.score += 1;
    if (finishIfDone(game)) { return { game: game, finished: true, notice: game.solo ? 'Geschafft in ' + game.result.moves + ' Zügen und ' + game.result.seconds + ' Sekunden.' : game.finishedDraw ? 'Unentschieden – ihr habt gleich viele Pärchen.' : me.nick + ' gewinnt die Partie!' }; }
    return { game: game, notice: me.nick + ' hat ein Pärchen geknuddelt und ist nochmal dran.' };
  }
  function resolve(game) { var opponent; if (!game || game.phase !== 'resolving') { return { error: 'Keine Karten zum Zurückdrehen.' }; } game.open.forEach(function (index) { game.cards[index].state = 'back'; }); game.open = []; game.phase = 'active'; if (game.solo) { return { game: game, notice: 'Du bist weiter am Zug.' }; } opponent = other(game, game.turn); game.turn = opponent.id; return { game: game, notice: opponent.nick + ' ist am Zug.' }; }
  function timeout(game) {
    var timedOut, rival;
    if (!game || game.phase !== 'active') { return { error: 'Keine aktive Partie.' }; }
    if (game.solo) { return { error: 'Im Allein-Modus gibt es keine Zugzeit.' }; }
    timedOut = find(game, game.turn); rival = other(game, timedOut.id);
    if (game.timeoutStreak === timedOut.id) { game.open.forEach(function (index) { game.cards[index].state = 'back'; }); game.open = []; game.phase = 'finished'; game.winner = rival.id; game.finishedDraw = false; return { game: game, finished: true, notice: timedOut.nick + ' hat zweimal hintereinander die Zugzeit verpasst.' }; }
    game.timeoutStreak = timedOut.id; game.open.forEach(function (index) { game.cards[index].state = 'back'; }); game.open = []; game.turn = rival.id; return { game: game, notice: timedOut.nick + ' hat die Zugzeit verpasst – ' + rival.nick + ' ist am Zug.' };
  }
  function resign(playerId, notice) { var game = gameFor(playerId), rival; if (!game || game.phase === 'finished') { return { error: 'Keine aktive Partie.' }; } game.open.forEach(function (index) { game.cards[index].state = 'back'; }); game.open = []; if (game.solo) { game.phase = 'finished'; game.abandoned = true; game.finishedAt = Date.now(); game.result = { moves: game.moves, seconds: elapsed(game) }; return { game: game, finished: true, notice: notice || 'Alleinpartie beendet.' }; } rival = other(game, playerId); game.phase = 'finished'; game.winner = rival.id; game.finishedDraw = false; return { game: game, finished: true, notice: notice || 'Aufgegeben – ' + rival.nick + ' gewinnt.' }; }
  return { start: start, flip: flip, resolve: resolve, timeout: timeout, resign: resign, snapshot: snapshot, getGame: gameFor, remove: function (game) { if (game) { game.players.forEach(function (entry) { delete games[entry.id]; }); } }, activeGameCount: function () { return Object.keys(games).filter(function (key) { return games[key].players[0].id === key && games[key].phase !== 'finished'; }).length; }, motifs: MOTIFS.slice(), createDeck: function (size) { return layout(size); } };
};
