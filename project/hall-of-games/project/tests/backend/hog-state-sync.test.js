const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../../src/backend');

function setup() {
  let time = 1000;
  const context = { HOG: { core: { random: { next: () => .75 } }, game: {}, ui: {} }, JSON, Date: class extends Date { static now() { return time; } }, Math, setTimeout: () => ({}), clearTimeout() {}, setInterval: () => ({}) };
  const load = file => vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file });
  ['core/HogStateSync.js', 'core/HogSessionPublisher.js', 'core/HogEventRouter.js'].forEach(load);
  const core = context.HOG.core, users = [1, 2].map(id => ({ getUserId: () => id, getNick: () => 'Test ' + id })), received = [];
  const session = { sendEvent(type, data) { received.push({ type, data }); } };
  return { core, context, load, users, session, received, advance(ms) { time += ms; } };
}

test('holt nur den eigenen unveränderlichen Stand ab und überspringt bereits bestätigte Revisionen', () => {
  const value = setup(), data = { id: 'g1', phase: 'active', player: { cards: [1, 2] } };
  value.core.stateSync.remember(1, 'hog:test:state', data, {}); data.player.cards.push(3);
  value.core.stateSync.remember(2, 'hog:test:state', { player: { cards: [8] } }, {});
  value.core.stateSync.recover(value.users[0], { type: 'hog:test:state', playerId: 2 }, value.session);
  assert.deepEqual(Array.from(value.received.at(-1).data.player.cards), [1, 2]);
  const revision = value.received.at(-1).data._hogSync.revision;
  value.core.stateSync.recover(value.users[0], { type: 'hog:test:state', revision }, value.session);
  assert.equal(value.received.length, 1);
  value.core.stateSync.recover(value.users[0], { type: 'hog:test:state', revision, force: true }, value.session);
  assert.equal(value.received.length, 2);
});

test('bindet nach einem Versandfehler die neue Sitzung wieder an und erreicht weiterhin den Gegner', () => {
  const value = setup(), opponent = [], maps = [{ 1: { sendEvent() { throw new Error('Unterbrochen'); } }, 2: { sendEvent(type, data) { opponent.push(data); } } }];
  const publish = turn => value.core.publishSessionState([{ id: '1' }, { id: '2' }], maps, 'hog:test:state', () => ({ phase: 'active', turn }));
  assert.equal(publish(1), 1); assert.equal(opponent.length, 1); assert.equal(maps[0][1], undefined);
  value.core.stateSync.recover(value.users[0], { type: 'hog:test:state' }, value.session);
  assert.equal(maps[0][1], value.session); assert.equal(publish(2), 0);
  assert.equal(value.received.at(-1).data.turn, 2); assert.ok(value.received.at(-1).data._hogSync.revision);
});

test('bewahrt einen verlorenen Endstand nach dem Entfernen der Spielsitzung auf', () => {
  const value = setup(), sessions = {};
  value.core.stateSync.remember(1, 'hog:test:state', { phase: 'finished', winner: 'you' }, sessions);
  value.core.stateSync.recover(value.users[0], { type: 'hog:test:state' }, value.session);
  assert.equal(value.received.at(-1).data.winner, 'you'); assert.equal(sessions[1], undefined);
  value.core.stateSync.forget(1);
  assert.equal(value.core.stateSync.recover(value.users[0], { type: 'hog:test:state' }, value.session), false);
});

test('meldet übergroße Projektionen als Versandfehler, ohne die Sitzung zu löschen', () => {
  const value = setup(), sessions = { 1: value.session };
  assert.equal(value.core.publishSessionState([{ id: '1' }], [sessions], 'hog:test:state', () => ({ text: 'x'.repeat(9000) })), 1);
  assert.equal(sessions[1], value.session); assert.equal(value.received.length, 0);
  value.core.stateSync.remember(1, 'hog:test:state', { text: 'x'.repeat(8950) }, sessions);
  value.core.stateSync.recover(value.users[0], { type: 'hog:test:state' }, value.session);
  assert.ok(JSON.stringify(value.received.at(-1).data).length < 9500);
});

test('weist unbekannte, fremde und abgelaufene Zustandsabfragen ab', () => {
  const value = setup(); value.core.stateSync.remember(1, 'hog:test:state', { phase: 'active' }, {});
  for (const type of ['hog:test:move', 'hog:other:state', '*']) assert.equal(value.core.stateSync.recover(value.users[0], { type }, value.session), false);
  assert.equal(value.core.stateSync.recover(value.users[1], { type: 'hog:test:state' }, value.session), false);
  value.advance(1800001); assert.equal(value.core.stateSync.recover(value.users[0], { type: 'hog:test:state' }, value.session), false);
});

test('stellt den nach Zug vier verlorenen 4-Knuddel-Stand über den zentralen Router wieder her', () => {
  const value = setup();
  ['core/HogAiLevels.js', 'core/HogBoardSearch.js', 'core/HogComputerTurns.js', 'core/HogAiView.js', 'core/HogPlayerColours.js', 'core/HogContactExpiry.js', 'games/four-knuddel/domain/FourKnuddelComputer.js', 'games/four-knuddel/domain/FourKnuddelMatch.js', 'games/four-knuddel/ui/HogFourKnuddelEvents.js'].forEach(value.load);
  const match = value.context.HOG.game.createFourKnuddelMatch(), events = value.context.HOG.ui.createFourKnuddelEvents(match, {}), seen = [];
  let drop = false;
  const session = { sendEvent(type, data) { if (!drop) seen.push(data); } }, other = { sendEvent() {} };
  events.startFromLobby({ players: [{ id: '1', nick: 'A' }, { id: '2', nick: 'B' }], settings: { timeout: false } }, [session, other]);
  for (const column of [0, 1, 0]) { const index = Number(match.getGame(1).turn) - 1; events.onEventReceived(value.users[index], 'hog:four:drop', { column }, index ? other : session); }
  assert.equal(seen.at(-1).turn, 'opponent'); drop = true;
  events.onEventReceived(value.users[1], 'hog:four:drop', { column: 1 }, other);
  for (let i = 0; i < 6; i++) events.onEventReceived(value.users[0], 'hog:four:ping', {}, session);
  assert.equal(seen.at(-1).turn, 'opponent'); drop = false;
  const router = value.core.createEventRouter({ registry: { onEventReceived() { throw new Error('Darf keinen Spielzug ausführen'); } } });
  router(value.users[0], 'hog:state-sync', { type: 'hog:four:state' }, session);
  assert.equal(seen.at(-1).turn, 'you'); assert.equal(match.getGame(1).board.flat().filter(Boolean).length, 4);
});
