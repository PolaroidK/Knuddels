const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('sendet den persönlichen Abschluss einmal und trennt alte Partien von einer neuen Sitzung', () => {
  const messages = [], reopened = [], released = [], timers = new Map(); let serial = 0;
  const root = path.resolve(__dirname, '../../../src/backend');
  const context = { HOG: { core: { computerTurns: { thinkDelay: () => 1 } }, game: {}, ui: {} }, Date, Math,
    setTimeout: fn => { timers.set(++serial, fn); return serial; }, clearTimeout: id => timers.delete(id) };
  for (const file of ['core/HogSessionPublisher.js', 'core/HogPlayerMatchIndex.js', ...['Scoring', 'Deck', 'Snapshot', 'Match', 'Computer'].map(name => 'games/knack/domain/Knack' + name + '.js'), 'games/knack/ui/HogKnackEvents.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context);
  }
  const match = context.HOG.game.createKnackMatch(() => 0), events = context.HOG.ui.createKnackEvents(match, { reopenLobby: user => reopened.push(user.getUserId()), onFinished: (game, ids) => released.push(Array.from(ids)) });
  const player = id => ({ id: String(id), nick: 'P' + id, options: { colour: ['red', 'yellow', 'blue'][id - 1] || 'green' } });
  const session = id => ({ sendEvent: (type, state) => messages.push({ id, state }) });
  const user = id => ({ getUserId: () => id });
  events.startFromLobby({ players: [1, 2, 3].map(player), settings: { timeout: false } }, [session(1), session(2), session(3)]);
  events.onEventReceived(user(1), 'hog:knack:replay', {}, session(1)); assert.equal(reopened.length, 0);
  events.onEventReceived(user(1), 'hog:knack:resign', {}, session(1));
  assert.equal(messages.filter(m => m.id === 1).at(-1).state.personalExit, true);
  const personalCount = messages.filter(m => m.id === 1).length;
  const nextRound = [...timers.values()][0]; nextRound();
  assert.equal(messages.filter(m => m.id === 1).length, personalCount);
  events.onEventReceived(user(1), 'hog:knack:replay', {}, session(1)); assert.deepEqual(reopened, [1]);
  events.startFromLobby({ players: [1, 4].map(player), settings: { timeout: false } }, [session('new-1'), session(4)]);
  const fresh = match.getGame(1); messages.length = 0;
  events.onEventReceived(user(2), 'hog:knack:resign', {}, session(2));
  assert.deepEqual(released, [['2', '3']]); assert.equal(match.getGame(1), fresh);
  assert.equal(messages.some(m => m.id === 'new-1'), false);
});
