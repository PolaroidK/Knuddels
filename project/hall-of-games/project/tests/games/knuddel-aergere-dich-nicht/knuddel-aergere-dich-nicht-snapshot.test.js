const test = require('node:test'), assert = require('node:assert/strict');
const { setup, plain } = require('./aergere-fixture');
const { installViews } = require('../../support/backend-views');
for (const count of [2, 3, 4]) for (const finishLast of [false, true]) test('vollständige lange Partie bleibt versendbar: ' + count + ', letzter Platz ' + finishLast, () => {
  const { context, match, computer, players } = setup(count), messages = [], sessions = {}, views = installViews(context);
  players.forEach(player => { player.computer = false; });
  const game = match.start(players, { finishMode: finishLast ? 'Bis zum letzten Platz' : 'Sieg beim ersten Ziel' }).game;
  context.HOG.core.viewSessions.registerGame('knuddel-aergere-dich-nicht', 'hog:aergere:state');
  const users = players.map(player => {
    const user = { getUserId: () => player.id, sendAppContent: () => ({ sendEvent(type, data) { messages.push(plain(data)); } }) }; views.attach(user);
    sessions[player.id] = context.HOG.core.viewSessions.open(user, { owner: 'game:knuddel-aergere-dich-nicht', matchId: game.id, mode: context.AppViewMode.Popup, create: () => context.AppContent.popupContent({}, 900, 820) }); return user;
  });
  let steps = 0, largest = 0, captures = 0, exits = 0;
  while (game.phase !== 'finished' && steps < 10000) {
    const active = game.players[game.turnIndex];
    const result = game.phase === 'roll' ? match.roll(active.id) : match.move(active.id, computer.choose(game, match, active.level).id);
    assert.equal(result.error, undefined); steps++;
    captures += result.events.filter(event => event.type === 'hit').length;
    exits += result.events.filter(event => event.type === 'move' && event.from === -1).length;
    assert.equal(context.HOG.core.publishSessionState(game.players, [sessions], 'hog:aergere:state', player => match.snapshot(game, player.id)), 0);
    for (const viewer of players) {
      const state = match.snapshot(game, viewer.id); largest = Math.max(largest, JSON.stringify(state).length);
      assert.ok(JSON.stringify(state).length <= 9000); assert.ok(state.events.length <= 12);
      assert.equal(state.eventFloor, state.events.length ? state.events[0].seq : game.eventSeq + 1);
      assert.deepEqual(plain(state.tokens.map(token => [token.id, token.progress])), plain(game.players.flatMap(player => player.tokens.map(token => [token.id, token.progress]))));
      state.events.filter(event => event.legal && event.turn !== 'you').forEach(event => assert.equal(event.legal.length, 0));
    }
    if (steps % 31 === 0) users.forEach(user => assert.equal(context.HOG.core.stateSync.recover(user, { type: 'hog:aergere:state', force: true }, sessions[user.getUserId()]), true));
  }
  assert.equal(game.phase, 'finished'); assert.ok(captures > 0); assert.ok(exits >= count * 4);
  if (finishLast) assert.deepEqual(plain(game.players.map(player => player.place).sort()), Array.from({ length: count }, (_, i) => i + 1));
  else assert.equal(game.players.find(player => player.id === game.winner).tokens.filter(token => token.progress >= 40).length, 4);
  messages.forEach(message => assert.ok(JSON.stringify(message).length <= 9500));
  console.log(count + ' Personen, letzter Platz ' + finishLast + ': ' + steps + ' Aktionen, ' + captures + ' Schläge, maximal ' + largest + ' Zeichen.');
});
test('gemischte tatsächliche KI-Partien behalten ihre Stufen und beenden beide angebotenen Varianten', () => {
  for (const count of [2, 4]) for (const finishLast of [false, true]) {
    const { match, computer, players } = setup(count), game = match.start(players, { finishMode: finishLast ? 'Bis zum letzten Platz' : '' }).game;
    assert.equal(game.players[1].level, players[1].level); let steps = 0;
    while (game.phase !== 'finished' && steps++ < 10000) {
      const active = game.players[game.turnIndex], piece = game.phase === 'move' && (active.computer ? computer.choose(game, match) : match.legal(game, active, game.dice)[0]);
      const result = game.phase === 'roll' ? match.roll(active.id) : match.move(active.id, piece.id); assert.equal(result.error, undefined);
      game.players.filter(player => !player.computer).forEach(player => assert.ok(JSON.stringify(match.snapshot(game, player.id)).length <= 9000));
    }
    assert.equal(game.phase, 'finished');
  }
});
test('ein Schlag benennt die Ausgangsmulde der geschlagenen Figur in deren eigener Bahn', () => {
  const { match, players } = setup(), game = match.start(players).game;
  game.players[0].tokens[0].progress = 3; game.players[1].tokens[0].progress = 24;
  match.roll(players[0].id, 1); const result = match.move(players[0].id, game.players[0].tokens[0].id);
  assert.equal(result.events.find(event => event.type === 'hit').from, 24);
});
test('alle Ergebnisansichten kehren unabhängig zurück und die geplante Wertung wird nicht abgebrochen', () => {
  const { context, match, players, timers } = setup(), lobbies = [], results = [];
  context.HOG.core.openGameTables = () => {}; context.HOG.core.publishSessionState = () => 0;
  const events = context.HOG.ui.createKnuddelAergereDichNichtEvents(match, { reopenLobby: user => lobbies.push(user.getUserId()), onGameFinished: game => results.push(game.id) });
  events.startFromLobby({ players: players.map(player => ({ ...player, options: { colour: player.colour } })), settings: { timeout: false } }, players.map(() => ({ sendEvent() {} })));
  const game = match.getGame(players[0].id), users = players.map(player => ({ getUserId: () => player.id }));
  events.onEventReceived(users[0], 'hog:aergere:replay', {}, {}); assert.equal(lobbies.length, 0);
  events.onEventReceived(users[0], 'hog:aergere:resign', {}, {}); assert.equal(game.phase, 'finished');
  events.onEventReceived(users[0], 'hog:aergere:replay', {}, {}); assert.equal(match.getGame(players[1].id), game);
  events.onEventReceived(users[1], 'hog:aergere:replay', {}, {}); assert.deepEqual(lobbies, players.map(player => player.id));
  timers.filter(timer => !timer.cancelled).forEach(timer => timer.work()); assert.deepEqual(results, [game.id]); assert.equal(match.activeGameCount(), 0);
});
test('verspätetes Entfernen einer alten Partie löscht keine inzwischen neue Partie', () => {
  const { match, players } = setup(), old = match.start(players).game; match.resign(players[0].id); match.releasePlayer(players[0].id);
  const fresh = match.start([players[0], { id: 'fresh-person', nick: 'Neu', colour: 'green' }]).game;
  assert.ok(fresh); match.remove(old); assert.equal(match.getGame(players[0].id), fresh);
});
test('eine Mehrpersonenaufgabe erfindet keinen Sieger nach der Reihenfolge der Sitzplätze', () => {
  for (const count of [3, 4]) {
    const { match, players } = setup(count), game = match.start(players).game;
    match.resign(players[count - 1].id); assert.equal(game.phase, 'finished'); assert.equal(game.winner, null);
    game.players.forEach(player => { const state = match.snapshot(game, player.id, 'Wieder verbunden', true); assert.equal(state.abandoned, true); assert.equal(state.winner, null); assert.match(state.notice, /abgebrochen/); });
  }
  const { match, players } = setup(4), game = match.start(players, { finishMode: 'Bis zum letzten Platz' }).game;
  game.players[1].place = 1; game.players[1].tokens.forEach((token, i) => { token.progress = 40 + i; });
  match.resign(players[3].id); assert.equal(game.winner, players[1].id);
});
