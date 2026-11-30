// Autoritative Partien und Eingabeprüfung. Die Zufallsquelle wird am Paketeinstieg injiziert.
HOG.game.createMeisterMatch = function (rules, snapshot, shuffle) {
  var games = {}, sequence = 0;
  function get(id) { return games[String(id)] || null; }
  function finish(game, seat, reason) { game.phase = 'finished'; game.winner = game.players[seat].id; game.reason = reason; game.turnDeadline = null; }
  function record(game, action) {
    var event = Object.assign({ seq: ++game.eventSeq, phase: game.phase, winner: game.winner, reason: game.reason, turnSeat: game.turnSeat, ply: game.ply }, action);
    game.events.push(event); if (game.events.length > 8) { game.events.shift(); }
  }
  function start(players, settings) {
    var deck, game;
    if (!players || players.length !== 2 || String(players[0].id) === String(players[1].id) || players.some(function (p) { return get(p.id); })) { return { error: 'Für diese Partie werden zwei freie Spielende benötigt.' }; }
    deck = shuffle(HOG.game.MeisterCards.list()).slice(0,5);
    game = { id: 'meister-' + (++sequence), players: players.map(function (p, seat) { return { id: String(p.id), nick: String(p.nick), computer: !!p.computer, colour: seat ? 'orange' : 'turquoise' }; }),
      board: rules.initial(), hands: [[deck[0].id,deck[1].id],[deck[2].id,deck[3].id]], exchange: deck[4].id,
      phase: 'active', turnSeat: deck[4].start, ply: 0, winner: null, reason: '', events: [], eventSeq: 0, timeoutEnabled: !settings || settings.timeout !== false };
    game.turn = game.players[game.turnSeat].id;
    game.players.forEach(function (p) { games[p.id] = game; }); return { game: game };
  }
  function move(id, action) {
    var game = get(id), chosen, next, piece, captured, seat;
    if (!game || game.phase !== 'active') { return { error: 'Es läuft keine aktive Partie.' }; }
    if (game.turn !== String(id)) { return { error: 'Du bist gerade nicht am Zug.' }; }
    if (!action || action.matchId !== game.id || action.ply !== game.ply) { return { error: 'Der Spielstand hat sich geändert. Bitte wähle deinen Zug erneut.' }; }
    chosen = rules.actions(game).filter(function (m) { return m.card === action.card && m.from === action.from && m.to === action.to; })[0];
    if (!chosen) { return { error: 'Dieser Zug ist mit deinen Karten nicht erlaubt.' }; }
    seat = game.turnSeat; piece = chosen.from === null ? 0 : game.board[chosen.from]; captured = chosen.to === null ? 0 : game.board[chosen.to]; next = rules.apply(game, chosen);
    game.board = next.board; game.hands = next.hands; game.exchange = next.exchange; game.turnSeat = next.turnSeat; game.turn = game.players[game.turnSeat].id; game.ply += 1;
    if (next.winnerSeat !== null) { finish(game, next.winnerSeat, next.reason); }
    record(game, { type: chosen.from === null ? 'pass' : 'move', seat: seat, card: chosen.card, from: chosen.from, to: chosen.to, piece: piece, captured: captured });
    return { game: game };
  }
  function resign(id, reason) { var game = get(id), seat; if (!game || game.phase !== 'active') { return { error: 'Es läuft keine aktive Partie.' }; } seat = game.players[0].id === String(id) ? 1 : 0; finish(game, seat, reason || 'Die Partie wurde aufgegeben.'); record(game, { type: 'finish' }); return { game: game }; }
  return { start: start, move: move, resign: resign, timeout: function (game) { return resign(game.turn, 'Die Zugzeit ist abgelaufen.'); },
    getGame: get, snapshot: snapshot,
    release: function (id) { var game=get(id); if (!game || game.phase!=='finished') { return false; } delete games[String(id)]; game.players.forEach(function (p) { if (p.computer && get(p.id)===game) { delete games[p.id]; } }); return true; },
    remove: function (game) { game.players.forEach(function (p) { if (get(p.id) === game) { delete games[p.id]; } }); },
    activeGameCount: function () { return Object.keys(games).filter(function (id) { return games[id].players[0].id === id && games[id].phase === 'active'; }).length; } };
};
