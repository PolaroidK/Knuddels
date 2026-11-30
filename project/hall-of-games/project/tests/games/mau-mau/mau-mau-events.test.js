const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('blendet Mau-Fangen nach der Schonfrist ohne weiteren Spielzug ein', () => {
  let now = 1000, serial = 0;
  const pending = new Map(), messages = [], root = path.resolve(__dirname, '../../../src/backend');
  const clock = Object.create(Date); clock.now = () => now;
  const context = { HOG: { game: {}, ui: {}, core: { computerTurns: { thinkDelay: () => 1 } } }, Math, Date: clock,
    setTimeout: (work, delay) => { pending.set(++serial, { work, at: now + delay }); return serial; },
    clearTimeout: id => pending.delete(id) };
  for (const file of ['core/HogSessionPublisher.js', 'games/mau-mau/domain/MauMauDeck.js', 'games/mau-mau/domain/MauMauRules.js', 'games/mau-mau/domain/MauMauGameLifecycle.js', 'games/mau-mau/domain/MauMauMatch.js', 'games/mau-mau/domain/MauMauComputer.js', 'games/mau-mau/ui/HogMauMauEvents.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context);
  }
  const match = context.HOG.game.createMauMauMatch(() => 0), events = context.HOG.ui.createMauMauEvents(match, {});
  const session = id => ({ sendEvent: (type, state) => messages.push({ id, state }) });
  const players = [1, 2].map(id => ({ id: String(id), nick: 'P' + id, options: { colour: id === 1 ? 'red' : 'blue' } }));
  events.startFromLobby({ players, settings: { timeout: true } }, [session(1), session(2)]);
  const game = match.getGame(1);
  game.players[0].hand = [{ id: 'H-9', suit: 'H', rank: '9' }, { id: 'H-Q', suit: 'H', rank: 'Q' }];
  game.top = { id: 'H-2', suit: 'H', rank: '2' }; game.currentSuit = 'H'; game.turn = '1';
  events.onEventReceived({ getUserId: () => 1 }, 'hog:mau-mau:play', { cardId: 'H-9' }, session(1));
  const deadline = game.turnDeadline;
  assert.equal(messages.filter(m => m.id === 2).at(-1).state.legal.catchMau, false);
  now += 901;
  for (const [id, job] of [...pending]) { if (job.at <= now) { pending.delete(id); job.work(); } }
  assert.equal(messages.filter(m => m.id === 2).at(-1).state.legal.catchMau, true);
  assert.equal(game.turnDeadline, deadline, 'Die Schonfrist darf die Zugzeit nicht neu starten');
  events.onEventReceived({ getUserId: () => 2 }, 'hog:mau-mau:catch', {}, session(2));
  assert.equal(game.players[0].hand.length, 3);
});

test('Aufgebende erhalten ihren Endzustand vor dem Entfernen der Sitzung', () => {
  const messages = [], root = path.resolve(__dirname, '../../../src/backend');
  const context = { HOG: { game: {}, ui: {}, core: { computerTurns: { thinkDelay: () => 1 } } }, Math, Date, setTimeout: () => 1, clearTimeout: () => {} };
  ['core/HogSessionPublisher.js', 'games/mau-mau/domain/MauMauDeck.js', 'games/mau-mau/domain/MauMauRules.js', 'games/mau-mau/domain/MauMauGameLifecycle.js', 'games/mau-mau/domain/MauMauMatch.js', 'games/mau-mau/domain/MauMauComputer.js', 'games/mau-mau/ui/HogMauMauEvents.js'].forEach(file => vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context));
  const match = context.HOG.game.createMauMauMatch(() => 0);
  const events = context.HOG.ui.createMauMauEvents(match, {});
  const session = id => ({ sendEvent: (type, state) => messages.push({ id, type, state }) });
  const players = [1, 2].map(id => ({ id: String(id), nick: 'P' + id, options: { colour: id === 1 ? 'red' : 'blue' } }));
  events.startFromLobby({ players, settings: { timeout: false, stacking: 'Ein' } }, [session(1), session(2)]);
  messages.length = 0;
  events.onEventReceived({ getUserId: () => 1 }, 'hog:mau-mau:resign', {}, session(1));
  assert.equal(messages.length, 2);
  assert.equal(messages.find(m => m.id === 1).state.phase, 'finished');
  assert.equal(messages.find(m => m.id === 1).state.legal.draw, false);
  assert.equal(messages.find(m => m.id === 2).state.winner, 'you');
  assert.equal(match.getGame(1), null);
});

test('kehrt nach Aufgabe zur Lobby zurück und trennt alte Meldungen von einer neu gestarteten Partie', () => {
  const messages = [], released = [], reopened = [], root = path.resolve(__dirname, '../../../src/backend');
  const context = { HOG: { game: {}, ui: {}, core: { computerTurns: { thinkDelay: () => 1 } } }, Math, Date, setTimeout: () => 1, clearTimeout: () => {} };
  for (const file of ['core/HogSessionPublisher.js', 'games/mau-mau/domain/MauMauDeck.js', 'games/mau-mau/domain/MauMauRules.js', 'games/mau-mau/domain/MauMauGameLifecycle.js', 'games/mau-mau/domain/MauMauMatch.js', 'games/mau-mau/domain/MauMauComputer.js', 'games/mau-mau/ui/HogMauMauEvents.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context);
  }
  const match = context.HOG.game.createMauMauMatch(() => 0);
  const events = context.HOG.ui.createMauMauEvents(match, { reopenLobby: user => reopened.push(user.getUserId()), onFinished: (game, ids) => released.push(Array.from(ids)) });
  const user = id => ({ getUserId: () => id });
  const session = id => ({ sendEvent: (type, state) => messages.push({ id, type, state }) });
  const player = id => ({ id: String(id), nick: 'P' + id, options: { colour: id === 1 ? 'red' : 'blue' } });
  const oldSessions = [session(1), session(2), session(3)];
  events.startFromLobby({ players: [1, 2, 3].map(player), settings: { timeout: false } }, oldSessions);
  events.onEventReceived(user(1), 'hog:mau-mau:replay', {}, oldSessions[0]);
  assert.equal(reopened.length, 0, 'Eine laufende Hand darf nicht durch Zur Lobby freigegeben werden');
  events.onEventReceived(user(1), 'hog:mau-mau:resign', {}, oldSessions[0]);
  assert.equal(messages.at(-3).state.players[0].resigned, true);
  events.onEventReceived(user(1), 'hog:mau-mau:replay', {}, oldSessions[0]);
  assert.deepEqual(reopened, [1]); assert.equal(match.getGame(1), null);
  const newSession = session('new-1');
  events.startFromLobby({ players: [1, 4].map(player), settings: { timeout: false } }, [newSession, session(4)]);
  const newGame = match.getGame(1); messages.length = 0;
  events.onEventReceived(user(2), 'hog:mau-mau:resign', {}, oldSessions[1]);
  assert.deepEqual(released, [['2', '3']]);
  assert.equal(messages.some(message => message.id === 'new-1'), false);
  assert.equal(match.getGame(1), newGame);
  events.onEventReceived(user(1), 'hog:mau-mau:connect', {}, newSession);
  assert.equal(messages.at(-1).id, 'new-1'); assert.equal(messages.at(-1).state.id, newGame.id);
});
