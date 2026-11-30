const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const domain = path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'games', 'knuddelleiter', 'domain');
function create() { const context = { HOG: { game: {}, core: {} }, Math: Object.create(Math) }, backend = path.resolve(domain, '..', '..', '..'); context.Math.random = () => .3; ['HogPlayerColours.js', 'HogDice.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(backend, 'core', file), 'utf8'), context, { filename: file })); ['KnuddelleiterBoard.js', 'KnuddelleiterSnapshot.js', 'KnuddelleiterMatch.js', 'KnuddelleiterComputer.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(domain, file), 'utf8'), context, { filename: file })); return { board: context.HOG.game.createKnuddelleiterBoard(), createMatch: context.HOG.game.createKnuddelleiterMatch }; }
function players(count) { return Array.from({ length: count }, (_, index) => ({ id: index + 1, nick: 'P' + (index + 1), colour: ['red', 'yellow', 'blue', 'green'][index] })); }

test('hält Ereignisse und sichtbare Wurfhistorie bis zum Ende langer Partien unter der Versandgrenze', () => {
  for (const count of [2, 4]) {
    const value = create(), match = value.createMatch(value.board), people = players(count).map((entry, index) => ({ ...entry, id: String(1000000000 + index), nick: 'Mobilprüfung Spieler ' + (index + 1) })), game = match.start(people).game;
    let seed = 7, steps = 0;
    while (game.phase !== 'finished' && steps++ < 300) {
      seed = (seed * 17 + 11) % 97; assert.ok(!match.roll(game.players[game.turnIndex].id, seed % 6 + 1).error);
      for (const entry of game.players) { const view = match.snapshot(game, entry.id); assert.ok(JSON.stringify(view).length <= 9000); assert.ok(view.events.length <= 12); assert.ok(view.diceHistory.length <= 12); assert.equal(view.events.at(-1).seq, game.eventSeq); assert.equal(view.players[0].position, game.players[0].position); }
    }
    assert.equal(game.phase, 'finished'); assert.ok(game.diceHistory.length > 12, 'Die vollständige Serverhistorie bleibt erhalten.');
  }
});

test('definiert feste Leitern und Rutschwege auf einem 100-Felder-Brett', () => {
  const setup = create(), board = setup.board;
  assert.equal(board.finish, 100); assert.equal(board.routes().length, 8);
  assert.equal(JSON.stringify(board.route(3)), JSON.stringify({ from: 3, to: 22, type: 'ladder' }));
  assert.equal(JSON.stringify(board.route(97)), JSON.stringify({ from: 97, to: 76, type: 'chute' }));
  assert.equal(board.route(1), null);
});

test('startet alle auf Feld null und laesst Leitern unmittelbar ausloesen', () => {
  const setup = create(), match = setup.createMatch(setup.board), game = match.start(players(3)).game, first = game.players[0];
  assert.deepEqual(Array.from(game.players, (entry) => entry.position), [0, 0, 0]);
  match.roll(first.id, 3);
  assert.equal(first.position, 22); assert.equal(game.lastTransition.type, 'ladder');
  assert.equal(game.diceHistory[0].value, 3); assert.equal(game.phase, 'roll');
});

test('loest jede sichtbare Leiter und jeden sichtbaren Rutschweg auf dem passenden Feld aus', () => {
  const routes = [{ from: 3, to: 22, type: 'ladder' }, { from: 18, to: 46, type: 'ladder' }, { from: 41, to: 79, type: 'ladder' }, { from: 71, to: 92, type: 'ladder' }, { from: 17, to: 6, type: 'chute' }, { from: 48, to: 26, type: 'chute' }, { from: 74, to: 53, type: 'chute' }, { from: 97, to: 76, type: 'chute' }];
  routes.forEach((route) => {
    const setup = create(), match = setup.createMatch(setup.board), game = match.start(players(2)).game, first = game.players[0];
    first.position = route.from - 1; match.roll(first.id, 1);
    assert.equal(first.position, route.to); assert.equal(game.lastTransition.from, route.from); assert.equal(game.lastTransition.to, route.to); assert.equal(game.lastTransition.type, route.type);
  });
});

test('erfordert die exakte 100 und beendet nur bei passendem Wurf', () => {
  const setup = create(), match = setup.createMatch(setup.board), game = match.start(players(2)).game, first = game.players[0];
  first.position = 99; match.roll(first.id, 4); assert.equal(first.position, 99); assert.equal(game.phase, 'roll'); assert.match(game.notice, /über Feld 100 hinausziehen/);
  game.turnIndex = game.players.indexOf(first); match.roll(first.id, 1); assert.equal(first.position, 100); assert.equal(game.phase, 'finished'); assert.equal(game.winner, first.id);
});

test('beendet nach Aufgabe aller bis auf einen aktiven Knuddel', () => {
  const setup = create(), match = setup.createMatch(setup.board), game = match.start(players(3)).game, first = game.players[0], second = game.players[1], third = game.players[2];
  match.resign(first.id); match.resign(second.id);
  assert.equal(first.active, false); assert.equal(second.active, false); assert.equal(game.phase, 'finished'); assert.equal(game.winner, third.id);
  assert.equal(match.snapshot(game, first.id).phase, 'finished'); assert.equal(match.snapshot(game, first.id).resigned, true);
});

test('gibt eine aufgegebene Spielerrolle fuer eine frische Partie frei', () => {
  const setup = create(), match = setup.createMatch(setup.board), game = match.start(players(3)).game, first = game.players[0];
  match.resign(first.id); match.releasePlayer(first.id);
  assert.equal(match.getGame(first.id), null);
  assert.ok(match.start([{ id: first.id, nick: first.nick, colour: first.colour }, { id: 9, nick: 'Neu', colour: 'purple' }]).game);
  assert.equal(match.getGame(game.players[1].id), game);
});

test('liefert beim Wiederverbinden die Positionen, Historie und letzte Route', () => {
  const setup = create(), match = setup.createMatch(setup.board), game = match.start(players(2)).game, first = game.players[0];
  match.roll(first.id, 3); const state = match.snapshot(game, first.id, 'Wieder da.', true);
  assert.equal(state.restore, true); assert.equal(state.players.filter((entry) => entry.id === first.id)[0].position, 22);
  assert.equal(state.diceHistory.length, 1); assert.equal(state.lastTransition.to, 22); assert.ok(state.events.length >= 3);
});

test('zeigt nach einer abgeschlossenen oder aufgegebenen Partie wieder die Lobby', () => {
  const root = path.resolve(__dirname, '..', '..', '..', 'src'), events = fs.readFileSync(path.join(root, 'backend', 'games', 'knuddelleiter', 'ui', 'HogKnuddelleiterEvents.js'), 'utf8'), lobby = fs.readFileSync(path.join(root, 'backend', 'games', 'knuddelleiter', 'ui', 'HogKnuddelleiterLobby.js'), 'utf8'), client = fs.readFileSync(path.join(root, 'client', 'games', 'knuddelleiter', 'app', 'knuddelleiter-game.js'), 'utf8');
  assert.match(events, /releaseResignedPlayer/); assert.match(events, /hasActiveGame/); assert.match(events, /releaseInactive/); assert.match(lobby, /events\.hasActiveGame\(user\)/); assert.match(lobby, /events\.releaseInactive\(user\)/); assert.match(client, /connectAttempts/); assert.match(client, /setTimeout\(connect, 700\)/);
});

test('liefert die vollständige Brettableitung und tatsächliche gemeinsame Wiedergabeverträge', () => {
  const root = path.resolve(__dirname, '../../../src'), client = path.join(root, 'client/games/knuddelleiter');
  const html = fs.readFileSync(path.join(client, 'index.html'),'utf8'), board = fs.readFileSync(path.join(client,'app/knuddelleiter-board.js'),'utf8');
  assert.match(html,/channel-theme\.js/); assert.match(html,/id="clock"/); assert.match(html,/hog-dice-arena\.js/); assert.match(html,/hog-event-playback\.js/); assert.match(html,/hog-board-viewport\.js/);
  assert.doesNotMatch(board,/labelPoint|routeImage|knuddelleiter-ladder-v3|knuddelleiter-snake-v4/);
  const geometry = {window:{}}; vm.runInNewContext(fs.readFileSync(path.join(client,'app/knuddelleiter-geometry.js'),'utf8'),geometry);
  const setup = create(); for(const route of setup.board.routes()) { const drawn=geometry.window.HogLeiterGeometry.route(route.from); assert.equal(drawn.to,route.to); assert.equal(drawn.type,route.type); }
  assert.match(fs.readFileSync(path.join(client,'styles/knuddelleiter-board.css'),'utf8'),/knuddelleiter-board-v5\.png/);
  for(const name of ['knuddelleiter-board-v4.png','knuddelleiter-ladder-v3.png','knuddelleiter-snake-v4.png'])assert.ok(fs.existsSync(path.join(root,'client/assets/boards',name)));
  assert.ok(fs.existsSync(path.join(root,'client/assets/game-art/knuddelleiter-catalog-card-v1.png'))); assert.ok(fs.existsSync(path.join(root,'client/assets/nicklist/knuddelleiter.png')));
});
