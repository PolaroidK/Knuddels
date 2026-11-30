const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..', '..', '..');
function playAgainst(computer) {
  const calls = { announced: 0, recorded: 0, removed: 0 };
  const game = { id: 'cross-test', phase: 'finished', players: [{ id: '1', computer: false }, { id: 'bot', computer: !!computer }] };
  const context = { HOG: { ui: {}, core: { publishSessionState: () => {} } }, JSON, setTimeout, clearTimeout };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'src', 'backend', 'games', 'knuddelkreuz', 'ui', 'HogKnuddelkreuzEvents.js'), 'utf8'), context);
  const events = context.HOG.ui.createKnuddelkreuzEvents({ roll: () => ({ game, finished: true, notice: 'Fertig.' }), remove: () => { calls.removed += 1; } }, () => ({}), {}, { onGameFinished: () => { calls.announced += 1; }, onFinished: () => { calls.recorded += 1; } });
  events.onEventReceived({ getUserId: () => '1' }, 'hog:cross:roll', null, { sendEvent: () => {} });
  return calls;
}

test('schreibt gegen die KI kein Ergebnis in menschliche Lobby-Statistiken', () => {
  assert.deepEqual(playAgainst(true), { announced: 1, recorded: 0, removed: 1 });
});

test('schreibt Ergebnisse von menschlichen Partien weiterhin in die Lobby-Statistik', () => {
  assert.deepEqual(playAgainst(false), { announced: 1, recorded: 1, removed: 1 });
});

test('überspringt geschlossene Popup-Sitzungen vor dem Broadcast', () => {
  const published = [];
  let sent = 0;
  const user = {
    getUserId: () => '1',
    getAppContentSession: () => null
  };
  const session = {
    getUser: () => user,
    sendEvent: () => { sent += 1; }
  };
  const game = { id: 'cross-stale', phase: 'roll', players: [{ id: '1', computer: false }] };
  const context = {
    HOG: { ui: {}, core: { publishSessionState: players => published.push(players.map(player => player.id)) } },
    AppViewMode: { Popup: 'popup' }, JSON, setTimeout, clearTimeout
  };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'src', 'backend', 'games', 'knuddelkreuz', 'ui', 'HogKnuddelkreuzEvents.js'), 'utf8'), context);
  const events = context.HOG.ui.createKnuddelkreuzEvents({
    roll: () => ({ game, notice: 'Wurf.' }),
    remove: () => {}
  }, () => ({}), {}, {});

  events.onEventReceived(user, 'hog:cross:roll', null, session);

  assert.deepEqual(published, [[]]);
  assert.equal(sent, 0);
});

test('startet eine Computerpartie ohne Zugzeit, wenn sie abgewählt wurde', () => {
  let scheduled = 0;
  const game = { id: 'cross-no-timeout', phase: 'roll', turn: '1', players: [{ id: '1', computer: false }, { id: 'bot', computer: true }], whiteResponses: {} };
  const context = {
    HOG: { ui: {}, core: { publishSessionState: () => {}, computerNames: { assign: () => {} } } },
    JSON,
    Date,
    clearTimeout: () => {},
    setTimeout: () => { scheduled += 1; return scheduled; }
  };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'src', 'backend', 'games', 'knuddelkreuz', 'ui', 'HogKnuddelkreuzEvents.js'), 'utf8'), context);
  const events = context.HOG.ui.createKnuddelkreuzEvents({
    start: () => ({ game }),
    remove: () => {}
  }, () => ({}), {}, {});

  const started = events.startComputer({ getUserId: () => '1', getNick: () => 'Alex' }, { timeout: false }, { sendEvent: () => {} });

  assert.equal(started.timeoutEnabled, false);
  assert.equal(started.turnDeadline, 0);
  assert.equal(scheduled, 0);
});
