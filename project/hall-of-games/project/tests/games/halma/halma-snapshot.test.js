const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { installViews } = require('../../support/backend-views');
const root = path.resolve(__dirname, '../../../src');
function setup(total) {
  const context = { HOG: { core: {}, game: {} } };
  const load = file => vm.runInNewContext(fs.readFileSync(path.join(root, 'backend', file), 'utf8'), context, { filename: file });
  load('core/HogAiLevels.js');
  for (const file of ['HalmaGeometry', 'HalmaMoves', 'HalmaGoalDistance', 'HalmaComputer', 'HalmaSnapshot', 'HalmaMatch']) load('games/halma/domain/' + file + '.js');
  for (const file of ['HogStateSync', 'HogSessionPublisher']) load('core/' + file + '.js');
  const geometry = context.HOG.game.createHalmaGeometry(), moves = context.HOG.game.createHalmaMoves(geometry);
  const match = context.HOG.game.createHalmaMatch(geometry, moves, context.HOG.game.createHalmaComputer(geometry, moves));
  const game = match.start(Array.from({ length: total }, (_, index) => ({ id: '9876543210-lange-kennung-' + index, nick: 'LangerHalmaTestnickname-' + index, colour: ['red', 'yellow', 'green', 'blue', 'purple', 'turquoise'][index] }))).game;
  const client = { window: {} };
  for (const file of ['halma-well-map', 'halma-state']) vm.runInNewContext(fs.readFileSync(path.join(root, 'client/games/halma/app', file + '.js'), 'utf8'), client);
  return { context, geometry, moves, match, game, expand: client.window.HogHalmaState.expand };
}
function plain(value) { return JSON.parse(JSON.stringify(value)); }

for (const total of [2, 3, 4, 6]) {
  test('lange gültige Halma-Partie bleibt vollständig versendbar und wiederaufnehmbar: ' + total, () => {
    const value = setup(total), { context, match, game, expand } = value, sessions = {}, received = [];
    const fixture = installViews(context); context.HOG.core.viewSessions.registerGame('halma', 'hog:halma:state');
    const users = game.players.map(player => {
      const user = { getUserId: () => player.id, sendAppContent: () => ({ sendEvent(type, data) { received.push({ type, data: plain(data) }); } }) };
      fixture.attach(user);
      sessions[player.id] = context.HOG.core.viewSessions.open(user, { owner: 'game:halma', matchId: game.id, mode: context.AppViewMode.Popup, create: () => context.AppContent.popupContent({}, 920, 840) });
      return user;
    });
    let seed = 817, largest = 0;
    const random = count => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed % count; };
    function publish() {
      assert.equal(context.HOG.core.publishSessionState(game.players, [sessions], 'hog:halma:state', player => match.snapshot(game, player.id)), 0);
      for (const player of game.players) {
        const packet = match.snapshot(game, player.id), expanded = expand(packet);
        largest = Math.max(largest, JSON.stringify(packet).length);
        assert.ok(JSON.stringify(packet).length <= 9000);
        assert.deepEqual(plain(expanded.pieces), plain(game.pieces));
        const expected = game.phase === 'active' && game.players[game.turnIndex] === player ? match.available(game, player) : [];
        assert.deepEqual(plain(expanded.legal.map(move => [move.token, move.routes.map(route => route.to)])), plain(expected.map(move => [move.token, move.routes.map(route => route.to)])));
        assert.deepEqual(plain(expanded.events.filter(event => event.type === 'move').map(event => [event.seq, event.token, event.from, event.path, event.to])), plain(game.events.filter(event => event.type === 'move').map(event => [event.seq, event.token, event.from, event.path, event.to])));
      }
    }
    publish();
    users.forEach(user => assert.equal(context.HOG.core.stateSync.recover(user, { type: 'hog:halma:state', force: true }, sessions[user.getUserId()]), true));
    for (let turn = 0; turn < 400 && game.phase === 'active'; turn++) {
      const player = game.players[game.turnIndex], options = match.available(game, player), entry = options[random(options.length)], route = entry.routes[random(entry.routes.length)];
      assert.equal(match.move(player.id, entry.token, route.to).error, undefined); publish();
      if (turn % 17 === 0) users.forEach(user => assert.equal(context.HOG.core.stateSync.recover(user, { type: 'hog:halma:state', force: true }, sessions[user.getUserId()]), true));
    }
    if (game.phase === 'active') assert.equal(match.resign(game.players[0].id).error, undefined);
    publish();
    assert.equal(game.phase, 'finished');
    for (const message of received) assert.ok(JSON.stringify(message.data).length <= 9500);
    assert.ok(received.some(message => message.data._hogSync && message.data._hogSync.recovery));
    console.log('Halma ' + total + ': höchstens ' + largest + ' Zeichen, alle Figuren/Ziele/Sprungpfade vollständig.');
  });
}

test('regelrechter Zielabschluss wird samt letzter Bewegung vollständig projiziert', () => {
  const { geometry, match, game, expand } = setup(2), player = game.players[0], target = geometry.camps(geometry.opposite(player.seat));
  const free = target.find(cell => geometry.neighbours(cell).some(next => !target.includes(next.id)));
  const before = geometry.neighbours(free).find(cell => !target.includes(cell.id)).id;
  const own = game.pieces.filter(piece => piece.owner === player.id);
  own.forEach((piece, index) => { piece.position = target.filter(cell => cell !== free)[index] || before; });
  const occupied = new Set(own.map(piece => piece.position));
  const others = geometry.cells().filter(cell => !occupied.has(cell.id) && cell.id !== free);
  game.pieces.filter(piece => piece.owner !== player.id).forEach((piece, index) => { piece.position = others[index].id; });
  const result = match.move(player.id, own[9].id, free);
  assert.equal(result.error, undefined); assert.equal(game.winner, player.id);
  const state = expand(match.snapshot(game, player.id));
  assert.equal(state.phase, 'finished'); assert.equal(state.winner, 'you'); assert.equal(state.players[0].target, 10);
  assert.deepEqual(plain(state.legal), []); assert.equal(state.events.at(-2).to, free);
});

test('späte Eingaben ohne vorhandene Partie liefern einen Fehler statt einer Ausnahme', () => {
  const { match } = setup(2);
  assert.match(match.move('unbekannt', 'figur', '0:0').error, /nicht am Zug/);
  assert.match(match.resign('unbekannt').error, /Keine aktive Partie/);
  assert.match(match.computerMove(null).error, /Kein Computerzug/);
});
for (const total of [2, 3, 4, 6]) {
  test('menschliche Züge und KI erreichen einen regulären, versendbaren Zielabschluss: ' + total, () => {
    const { context, geometry, moves, match, game, expand } = setup(total), computer = context.HOG.game.createHalmaComputer(geometry, moves);
    game.players.forEach((player, index) => { player.computer = index > 0; player.level = 'medium'; });
    const sessions = {}, fixture = installViews(context), messages = [];
    context.HOG.core.viewSessions.registerGame('halma', 'hog:halma:state');
    const user = { getUserId: () => game.players[0].id, sendAppContent: () => ({ sendEvent(type, data) { messages.push(plain(data)); } }) };
    fixture.attach(user); sessions[user.getUserId()] = context.HOG.core.viewSessions.open(user, { owner: 'game:halma', matchId: game.id, mode: context.AppViewMode.Popup, create: () => context.AppContent.popupContent({}, 920, 840) });
    let turns = 0, jumps = 0;
    while (game.phase === 'active' && turns < 600) {
      const player = game.players[game.turnIndex];
      const choice = player.computer ? match.computerMove(game) : (() => { const move = computer.choose(game, match.available(game, player), player); return match.move(player.id, move.token, move.to); })();
      assert.equal(choice.error, undefined);
      assert.equal(new Set(game.pieces.map(piece => piece.position)).size, total * 10);
      jumps += game.events.filter(event => event.type === 'move' && event.path.length > 1).length;
      assert.equal(context.HOG.core.publishSessionState(game.players, [sessions], 'hog:halma:state', entry => match.snapshot(game, entry.id)), 0);
      for (const viewer of game.players) {
        const packet = match.snapshot(game, viewer.id); assert.ok(JSON.stringify(packet).length <= 9000);
        assert.deepEqual(plain(expand(packet).pieces), plain(game.pieces));
      }
      turns++;
    }
    assert.equal(game.phase, 'finished', 'Die KI darf nicht bei neun Zielmulden endlos pendeln.');
    const winner = game.players.find(player => player.id === game.winner), target = geometry.camps(geometry.opposite(winner.seat));
    assert.equal(game.pieces.filter(piece => piece.owner === winner.id && target.includes(piece.position)).length, 10);
    assert.equal(game.events.at(-1).type, 'finish'); assert.equal(game.events.at(-2).type, 'move'); assert.ok(jumps > 0);
    assert.equal(context.HOG.core.stateSync.recover(user, { type: 'hog:halma:state', force: true }, sessions[user.getUserId()]), true);
    messages.forEach(packet => assert.ok(JSON.stringify(packet).length <= 9500));
    console.log('Regulärer Halma-Abschluss ' + total + ': ' + turns + ' gültige Züge, mit Mehrfachsprüngen und Wiederaufnahme.');
  });
}

test('Sprungketten bieten die unveränderte Ausgangsmulde nicht als Zugziel an', () => {
  const { moves } = setup(2), piece = { id: 'a', owner: 'a', position: '0:0' };
  const routes = moves.forPiece([piece, { id: 'b', owner: 'b', position: '1:0' }, { id: 'c', owner: 'b', position: '3:0' }], piece);
  assert.ok(routes.some(route => route.to === '4:0')); assert.ok(routes.every(route => route.to !== '0:0'));
});
