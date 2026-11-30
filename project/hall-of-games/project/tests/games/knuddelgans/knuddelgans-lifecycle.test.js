const test = require('node:test'), assert = require('node:assert/strict');
const { setup } = require('./gans-fixture');

test('hält die eigene Aufgabeansicht bis zur ausdrücklich gewählten Lobby offen', () => {
  const f = setup(); let closed = 0;
  const session = { sendEvent(type, data) { f.messages.push({ type, data }); } }, user = { getUserId: () => f.players[0].id, getNick: () => f.players[0].nick };
  const events = f.context.HOG.ui.createKnuddelgansEvents(f.match, { openGame: () => session, closeGame() { closed++; } });
  events.startFromLobby({ players: f.players.map(p => ({ ...p, options: { colour: p.colour } })), settings: { timeout: false } }, [session, session]);
  events.onEventReceived(user, 'hog:gans:resign', {}, session);
  assert.equal(closed, 0); assert.ok(f.messages.some(m => m.type === 'hog:gans:state' && m.data.resigned));
});

test('lässt wartende Figuren auf Brunnen und Gefängnis nicht selbst weiterwürfeln', () => {
  for (const position of [31, 52]) {
    const f = setup(), game = f.match.start(f.players).game;
    game.players[0].position = position; game.players[0].firstRoll = false;
    const result = f.match.roll(f.players[0].id, [2, 3]); assert.ok(result.error); assert.equal(game.players[0].position, position);
  }
});

test('überspringt Wartende, löst sie regelgerecht ab und beendet ausschließlich unauflösbares Warten unentschieden', () => {
  const f = setup(), game = f.match.start(f.players).game, [a, b] = game.players;
  a.position = 26; a.firstRoll = false; f.match.roll(a.id, [2, 3]); assert.equal(a.position, 31); assert.equal(game.turnIndex, 1);
  b.firstRoll = false; b.position = 21; f.match.roll(b.id, [1, 1]); assert.equal(game.turnIndex, 1); assert.equal(a.position, 31);
  b.position = 26; f.match.roll(b.id, [2, 3]); assert.equal(a.position, 26); assert.equal(b.position, 31); assert.equal(game.turnIndex, 0);
  a.position = 47; f.match.roll(a.id, [2, 3]); assert.equal(game.phase, 'finished'); assert.equal(game.winner, null); assert.equal(game.endReason, 'blocked');
});

test('beendet auch einen Gans-Folgezug auf einem Warte- oder Aussetzfeld', () => {
  for (const [from, dice, target] of [[23, [1, 3], 31], [9, [2, 3], 19], [30, [5, 6], 52]]) {
    const f = setup(), game = f.match.start(f.players).game;
    game.players[0].position = from; game.players[0].firstRoll = false; f.match.roll(f.players[0].id, dice);
    assert.equal(game.players[0].position, target); assert.equal(game.turnIndex, 1);
  }
});

test('gibt nur den ausdrücklich verlassenen Platz frei und schützt neue Partien vor später Altbereinigung', () => {
  const f = setup(4), game = f.match.start(f.players).game;
  f.match.resign(f.players[0].id); f.match.releasePlayer(f.players[0].id);
  assert.equal(f.match.getGame(f.players[1].id), game); assert.equal(f.match.activeGameCount(), 1);
  const replacement = f.match.start([f.players[0], { id: 'neu', nick: 'Neu', colour: 'pink' }]).game;
  f.match.remove(game); assert.equal(f.match.getGame(f.players[0].id), replacement); assert.equal(f.match.activeGameCount(), 1);
});

test('rollt nach Zeitablauf serverseitig genau einmal und ignoriert den alten Timer eines Gans-Folgezugs', () => {
  const f = setup(), user = { getUserId: () => f.players[0].id }, session = { sendEvent(type, data) { f.messages.push({ type, data }); } };
  const events = f.context.HOG.ui.createKnuddelgansEvents(f.match, { openGame: () => session });
  const game = events.startFromLobby({ players: f.players.map(p => ({ ...p, options: { colour: p.colour } })), settings: { timeout: true } }, [session, session]).game;
  const old = f.timers.at(-1); assert.equal(old.delay, 30000);
  f.match.roll(f.players[0].id, [2, 3]); const seq = game.eventSeq; old.work(); assert.equal(game.eventSeq, seq);
  events.onEventReceived(user, 'hog:gans:roll', {}, session);
  const timer = f.timers.at(-1), active = game.players[game.turnIndex]; timer.work();
  assert.ok(game.events.some(event => event.type === 'roll' && event.automatic));
  const after = game.eventSeq; timer.work(); assert.equal(game.eventSeq, after); assert.ok(active);
});

test('behält Ergebnisansichten und deren verspätete Wertung von einer neuen Partie getrennt', () => {
  const f = setup(), session = { sendEvent() {} }, user = { getUserId: () => f.players[0].id }; let released;
  const events = f.context.HOG.ui.createKnuddelgansEvents(f.match, { openGame: () => session, reopenLobby() {}, onFinished(game, ids) { released = ids; } });
  const game = events.startFromLobby({ players: f.players.map(p => ({ ...p, options: { colour: p.colour } })), settings: { timeout: false } }, [session, session]).game;
  events.onEventReceived(user, 'hog:gans:resign', {}, session); const pending = f.timers.at(-1);
  events.onEventReceived(user, 'hog:gans:replay', {}, session);
  const replacement = f.match.start([f.players[0], { id: 'neu', nick: 'Neu', colour: 'pink' }]).game; pending.work();
  assert.deepEqual(Array.from(released), [f.players[1].id]); assert.equal(f.match.getGame(f.players[0].id), replacement); assert.equal(f.match.getGame(f.players[1].id), game);
});

test('überschreibt nach eigener Lobby-Rückkehr niemals die Wiederaufnahme einer neuen Partie durch die alte', () => {
  const f = setup(4), own = f.players[0], messages = [];
  const sessions = f.players.map(player => ({ sendEvent(type, data) { messages.push({ player: player.id, type, data }); } }));
  const user = player => ({ getUserId: () => player.id, getNick: () => player.nick });
  const events = f.context.HOG.ui.createKnuddelgansEvents(f.match, { openGame: session => session, reopenLobby() {} });
  const open = (people, list) => events.startFromLobby({ players: people.map(player => ({ ...player, options: { colour: player.colour } })), settings: { timeout: false } }, list).game;
  const old = open(f.players, sessions); events.onEventReceived(user(own), 'hog:gans:resign', {}, sessions[0]); events.onEventReceived(user(own), 'hog:gans:replay', {}, sessions[0]);
  const replacement = open([own, { id: 'neu', nick: 'Neu', colour: 'pink' }], [sessions[0], { sendEvent() {} }]);
  events.onEventReceived(user(f.players[1]), 'hog:gans:roll', {}, sessions[1]); assert.equal(old.phase, 'roll');
  assert.equal(messages.filter(message => message.player === own.id).at(-1).data.id, replacement.id);
  f.context.HOG.core.stateSync.recover(user(own), { type: 'hog:gans:state', force: true }, sessions[0]);
  assert.equal(messages.at(-1).data.id, replacement.id);
});
