// Hält die serverautoritativen Kachelzüge, Pfadverfolgung und Ausscheiden zusammen.
HOG.game.createKnuddelpfadeMatch = function (tiles, random) {
  var games = {}, serial = 0, starts = [{ x: 0, y: 5, entry: 5 }, { x: 5, y: 0, entry: 1 }, { x: 5, y: 5, entry: 4 }, { x: 0, y: 0, entry: 0 }], colours = HOG.core.playerColours.values, roll = random && random.next || (HOG.core && HOG.core.random && HOG.core.random.next) || function () { return .5; };
  function id(value) { return String(value); }
  function key(x, y) { return x + ':' + y; }
  function gameFor(playerId) { return games[id(playerId)] || null; }
  function player(game, playerId) { return game && game.players.filter(function (entry) { return entry.id === id(playerId); })[0] || null; }
  function alive(game) { return game.players.filter(function (entry) { return entry.alive; }); }
  function nextTurn(game) { var tries = 0; do { game.turnIndex = (game.turnIndex + 1) % game.players.length; tries += 1; } while (!game.players[game.turnIndex].alive && tries <= game.players.length); }
  function shuffle(values) { var deck = values.slice(), at, picked, current; for (at = deck.length - 1; at > 0; at -= 1) { picked = Math.floor(roll() * (at + 1)); current = deck[at]; deck[at] = deck[picked]; deck[picked] = current; } return deck; }
  function refill(game, member) { if (!game.deck.length) { game.deck = shuffle(tiles.templates()); } member.hand.push(game.deck.pop()); }
  function finishIfNeeded(game) { var left = alive(game); if (left.length <= 1) { game.phase = 'finished'; game.winner = left[0] ? left[0].id : null; game.notice = left[0] ? left[0].nick + ' bleibt als Letztes auf dem Pfad und gewinnt!' : 'Alle Knuddel haben das Brett verlassen – unentschieden.'; return true; } return false; }
  function direction(port) { var side = Math.floor(port / 2); return [{ x: 0, y: -1, entry: [5, 4][port] }, { x: 1, y: 0, entry: [7, 6][port - 2] }, { x: 0, y: 1, entry: [1, 0][port - 4] }, { x: -1, y: 0, entry: [3, 2][port - 6] }][side]; }
  function follow(game, member, trace) {
    var tile, exit, step, at, others;
    while (member.alive) {
      tile = game.board[key(member.x, member.y)];
      if (!tile) { return false; }
      exit = tiles.exit(tile, member.entry); trace.push({ x: member.x, y: member.y, entry: member.entry, exit: exit }); step = direction(exit); member.x += step.x; member.y += step.y; member.entry = step.entry;
      if (member.x < 0 || member.x > 5 || member.y < 0 || member.y > 5) { member.alive = false; game.notice = member.nick + ' folgt dem Pfad vom Brett und scheidet aus.'; return true; }
      at = key(member.x, member.y); others = alive(game).filter(function (entry) { return entry !== member && entry.x === member.x && entry.y === member.y && !game.board[at]; });
      if (others.length) { member.alive = false; others.forEach(function (entry) { entry.alive = false; }); game.notice = 'Zwei Knuddel treffen auf demselben freien Pfadfeld zusammen und scheiden aus.'; return false; }
    }
  }
  function snapshot(game, playerId, notice) {
    var mine = player(game, playerId), active = game.players[game.turnIndex];
    if (!game || !mine) { return { phase: 'idle', notice: notice || 'Starte eine Partie Knuddelpfade.' }; }
    return { id: game.id, phase: game.phase, board: Object.keys(game.board).map(function (name) { var tile = game.board[name]; return { x: tile.x, y: tile.y, template: tile.template, connections: tiles.connections(tile.template), rotation: tile.rotation, owner: tile.owner }; }), players: game.players.map(function (entry) { return { id: entry.id, nick: entry.nick, colour: entry.colour, x: entry.x, y: entry.y, entry: entry.entry, alive: entry.alive, computer: !!entry.computer }; }), hand: mine.hand.map(function (template) { return { template: template, connections: tiles.connections(template) }; }), playerId: mine.id, turn: active && active.id === mine.id ? 'you' : 'opponent', turnNick: active && active.nick, winner: game.winner === mine.id ? 'you' : game.winner ? 'opponent' : game.phase === 'finished' ? 'draw' : null, notice: notice || game.notice, trails: game.trails.slice(), lastMove: game.lastMove || null };
  }
  function start(players) {
    var used = {}, game;
    if (!players || players.length < 2 || players.length > 4 || players.some(function (entry) { return !entry || used[id(entry.id)] || (used[id(entry.id)] = true, gameFor(entry.id)); })) { return { error: 'Es werden zwei bis vier freie Spielende benötigt.' }; }
    game = { id: 'paths-' + (++serial), players: HOG.core.playerColours.assign(players).map(function (entry, index) { return { id: id(entry.id), nick: String(entry.nick), colour: colours.indexOf(entry.colour) >= 0 ? entry.colour : colours[index], computer: !!entry.computer, x: starts[index].x, y: starts[index].y, entry: starts[index].entry, alive: true, hand: [], }; }), board: {}, deck: [], trails: [], turnIndex: 0, phase: 'active', winner: null, notice: '', lastMove: null };
    game.players.forEach(function (entry) { refill(game, entry); refill(game, entry); refill(game, entry); games[entry.id] = game; });
    game.notice = game.players[0].nick + ' eröffnet die Pfade.'; return { game: game, notice: game.notice };
  }
  function place(playerId, handIndex, rotation) {
    var game = gameFor(playerId), member = player(game, playerId), index = Number(handIndex), tile, trace = [], leftBoard;
    if (!game || game.phase !== 'active' || !member || !member.alive) { return { error: 'Keine aktive Knuddelpfade-Partie.' }; }
    if (game.players[game.turnIndex] !== member) { return { error: 'Du bist gerade nicht am Zug.' }; }
    if (index < 0 || index >= member.hand.length || Math.floor(index) !== index) { return { error: 'Wähle eine deiner Wegkacheln.' }; }
    if (game.board[key(member.x, member.y)]) { return { error: 'An dieser Stelle liegt bereits eine Wegkachel.' }; }
    tile = { x: member.x, y: member.y, template: member.hand.splice(index, 1)[0], rotation: tiles.normalize(rotation), owner: member.id }; game.board[key(tile.x, tile.y)] = tile; refill(game, member); leftBoard = follow(game, member, trace); game.lastMove = { player: member.id, trace: trace, leftBoard: !!leftBoard }; game.trails.push(game.lastMove); if (!finishIfNeeded(game)) { nextTurn(game); game.notice = game.players[game.turnIndex].nick + ' ist am Zug.'; }
    return { game: game, notice: game.notice };
  }
  function resign(playerId, notice) { var game = gameFor(playerId), member = player(game, playerId); if (!game || !member || !member.alive || game.phase !== 'active') { return { error: 'Keine aktive Partie.' }; } member.alive = false; game.notice = notice || member.nick + ' gibt auf.'; if (!finishIfNeeded(game) && game.players[game.turnIndex] === member) { nextTurn(game); } return { game: game, notice: game.notice }; }
  function release(playerId) { var game = gameFor(playerId), member = player(game, playerId); if (!member || game.phase !== 'finished' && member.alive) { return false; } delete games[id(playerId)]; return true; }
  return { start: start, release: release, place: place, resign: resign, snapshot: snapshot, getGame: gameFor, remove: function (game) { if (game) { game.players.forEach(function (entry) { if (games[entry.id] === game) { delete games[entry.id]; } }); } }, activeGameCount: function () { var active = {}; Object.keys(games).forEach(function (entry) { if (games[entry].phase === 'active') { active[games[entry].id] = true; } }); return Object.keys(active).length; } };
};
