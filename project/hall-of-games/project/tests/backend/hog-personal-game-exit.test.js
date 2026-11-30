const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const packages = [
  { id: 'knack', name: 'Knack', files: ['KnackScoring', 'KnackDeck', 'KnackSnapshot', 'KnackMatch', 'KnackComputer'] },
  { id: 'knuddelpoker', name: 'Knuddelpoker', files: ['KnuddelpokerRules', 'KnuddelpokerMatch', 'KnuddelpokerComputer'] },
  { id: 'knuddelzehn', name: 'Knuddelzehn', files: ['KnuddelzehnRules', 'KnuddelzehnSnapshot', 'KnuddelzehnMatch', 'KnuddelzehnComputer'] }
];
for (const spec of packages) test(spec.name + ': persönlicher Abschluss bleibt einmalig und alte Partien greifen nicht in neue Sitzungen ein', () => {
  const messages = [], reopened = [], released = [], timers = new Map(); let serial = 0;
  const context = { HOG: { core: { computerTurns: { thinkDelay: () => 1 }, random: { next: () => .2, index: () => 0 } }, game: {}, ui: {} }, Math, Date,
    setTimeout: fn => { timers.set(++serial, fn); return serial; }, clearTimeout: id => timers.delete(id) };
  const root = path.resolve(__dirname, '../../src/backend');
  for (const file of ['core/HogSessionPublisher', 'core/HogPlayerMatchIndex', 'core/HogPlayerColours', 'core/HogDice', ...spec.files.map(name => 'games/' + spec.id + '/domain/' + name), 'games/' + spec.id + '/ui/Hog' + spec.name + 'Events']) {
    vm.runInNewContext(fs.readFileSync(path.join(root, file + '.js'), 'utf8'), context);
  }
  const match = context.HOG.game['create' + spec.name + 'Match'](() => .2), events = context.HOG.ui['create' + spec.name + 'Events'](match, { reopenLobby: user => reopened.push(user.getUserId()), onFinished: (game, ids) => released.push(Array.from(ids)) });
  const player = id => ({ id: String(id), nick: 'P' + id, options: { colour: ['red', 'yellow', 'blue', 'green'][id - 1] } });
  const session = id => ({ sendEvent: (type, state) => messages.push({ id, state }) });
  const user = id => ({ getUserId: () => id });
  const prefix = 'hog:' + spec.id + ':';
  events.startFromLobby({ players: [1, 2, 3].map(player), settings: { timeout: false } }, [session(1), session(2), session(3)]);
  events.onEventReceived(user(1), prefix + 'replay', {}, session(1)); assert.equal(reopened.length, 0);
  events.onEventReceived(user(1), prefix + 'resign', {}, session(1));
  assert.equal(messages.filter(m => m.id === 1).at(-1).state.personalExit, true);
  assert.equal(messages.filter(m => m.id === 1).at(-1).state.phase, 'finished');
  const sent = messages.filter(m => m.id === 1).length; events.notifyShutdown();
  assert.equal(messages.filter(m => m.id === 1).length, sent);
  events.onEventReceived(user(1), prefix + 'replay', {}, session(1)); assert.deepEqual(reopened, [1]);
  events.startFromLobby({ players: [1, 4].map(player), settings: { timeout: false } }, [session('new-1'), session(4)]);
  const fresh = match.getGame(1); messages.length = 0;
  events.onEventReceived(user(2), prefix + 'resign', {}, session(2));
  assert.deepEqual(released, [['2', '3']]); assert.equal(match.getGame(1), fresh);
  assert.equal(messages.some(m => m.id === 'new-1'), false);
});
