const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadEvents() {
  const timers = [];
  const context = { HOG: { core: { random: { index: () => 0 } }, game: {}, ui: {} }, JSON, Date, setTimeout(fn) { timers.push(fn); return { unref() {} }; }, clearTimeout() {}, setInterval() {} };
  const root = path.resolve(__dirname, '..', '..', 'src', 'backend', 'games', 'billiard');
  const pool = path.resolve(__dirname, '..', '..', 'src', 'backend', 'shared', 'pool');
  const computerTurns = path.resolve(__dirname, '..', '..', 'src', 'backend', 'core', 'HogComputerTurns.js');
  vm.runInNewContext(fs.readFileSync(computerTurns, 'utf8'), context, { filename: 'HogComputerTurns.js' });
  ['pool-geometry.js', 'pool-physics-core.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(pool, 'physics', file), 'utf8'), context, { filename: file }));
  const publisher = path.resolve(__dirname, '..', '..', 'src', 'backend', 'core', 'HogSessionPublisher.js');
  vm.runInNewContext(fs.readFileSync(publisher, 'utf8'), context, { filename: 'HogSessionPublisher.js' });
  const contacts = path.resolve(__dirname, '..', '..', 'src', 'backend', 'core', 'HogContactExpiry.js');
  vm.runInNewContext(fs.readFileSync(contacts, 'utf8'), context, { filename: 'HogContactExpiry.js' });
  ['PoolBoardState.js', 'PoolShotRules.js', 'PoolComputer.js', 'PoolComputerQueue.js'].forEach((file) => {
    vm.runInNewContext(fs.readFileSync(path.join(pool, 'domain', file), 'utf8'), context, { filename: file });
  });
  ['EightBallPocketRule.js', 'EightBallSnapshot.js', 'EightBallGroupNotice.js', 'EightBallComputerPlanning.js', 'EightBallGameState.js', 'EightBallShotResolver.js', 'EightBallMatch.js'].forEach((file) => {
    vm.runInNewContext(fs.readFileSync(path.join(root, 'domain', file), 'utf8'), context, { filename: file });
  });
  ['HogPoolTurnFlow.js', 'HogPoolEvents.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(pool, 'ui', file), 'utf8'), context, { filename: file }));
  const events = context.HOG.ui.createEightBallEvents(context.HOG.game.createEightBallMatch());
  events.runNextTimer = () => { const timer = timers.shift(); if (timer) { timer(); } };
  return events;
}

function user(id, nick) { return { getUserId: () => id, getNick: () => nick }; }
function session() { return { events: [], sendEvent(type, data) { this.events.push({ type, data }); } }; }
function startOnline(events, alex, bea) { events.startFromLobby({ players: [{ id: '1', nick: 'Alex' }, { id: '2', nick: 'Bea' }], settings: { timeout: true } }, [alex, bea]); }
const CUE = { cueX: .635, cueY: .57125 };
function board() {
  return { balls: ['cue'].concat(Array.from({ length: 15 }, (_, index) => index + 1)).map((id) => ({ id, x: 100, y: 100, out: false })) };
}

test('verteilt den Stoß sofort und übernimmt danach nur das Client-Ergebnis', () => {
  const events = loadEvents();
  const alex = session();
  const bea = session();
  startOnline(events, alex, bea);
  assert.equal(alex.events.at(-1).data.turn, 'you');
  assert.equal(bea.events.at(-1).data.turn, 'opponent');
  events.onEventReceived(user(1, 'Alex'), 'hog:8ball:shot-start', Object.assign({ dx: 1, dy: 0, power: 70, clientShotId: 'client-1' }, CUE), alex);
  assert.equal(alex.events.at(-1).type, 'hog:8ball:shot');
  assert.equal(bea.events.at(-1).type, 'hog:8ball:shot');
  assert.equal(alex.events.at(-1).data.shotId, bea.events.at(-1).data.shotId);
  assert.match(alex.events.at(-1).data.shotId, /^8-1-\d+$/);
  assert.equal(alex.events.at(-1).data.board.balls.length, 16);
  assert.equal(alex.events.at(-1).data.clientShotId, 'client-1');
  assert.ok(JSON.stringify(alex.events.at(-1).data).length <= 9000);
  const shot = alex.events.at(-1).data;
  events.onEventReceived(user(1, 'Alex'), 'hog:8ball:shot-end', { shotId: shot.shotId, outcome: { firstBall: 1, railBalls: [], pocketed: [], pockets: {}, scratch: false, board: shot.board } }, alex);
  assert.equal(alex.events.at(-1).type, 'hog:8ball:state');
  assert.equal(alex.events.at(-1).data.rolling, false);
  assert.equal(alex.events.some((event) => event.type === 'hog:8ball:shot-result'), false);
});

test('sendet den Spielstand trotz toter 8-Ball-Sitzung an den Gegner', () => {
  const events = loadEvents(), bea = session();
  startOnline(events, { sendEvent() { throw new Error('closed'); } }, bea);
  assert.equal(bea.events.at(-1).type, 'hog:8ball:state');
});

test('beendet einen Computerstoß erst mit seinem lokalen Client-Ergebnis', () => {
  const events = loadEvents();
  const alex = session();
  events.startComputer(user(1, 'Alex'), { level: 'medium', timeout: true }, alex);
  const boardBeforePlanning = alex.events.at(-1).data.board;
  events.runNextTimer();
  assert.equal(alex.events.at(-1).type, 'hog:8ball:bot-shot');
  assert.equal(alex.events.at(-1).data.aimDelay, 2500);
  assert.deepEqual(alex.events.at(-1).data.board, boardBeforePlanning);
  const shot = alex.events.at(-1).data;
  events.onEventReceived(user(1, 'Alex'), 'hog:8ball:bot-shot-end', { shotId: shot.shotId, outcome: { firstBall: 1, railBalls: [], pocketed: [], pockets: {}, scratch: false, board: shot.board } }, alex);
  assert.equal(alex.events.at(-1).type, 'hog:8ball:state');
});

test('übergibt Computerstöße mit vollständigem Brett und ohne optionale undefined-Felder', () => {
  const events = loadEvents(), received = [];
  function assertJson(value) {
    if (value === null || ['string', 'boolean'].includes(typeof value)) { return; }
    if (typeof value === 'number') { assert.ok(Number.isFinite(value)); return; }
    assert.equal(typeof value, 'object', 'Optionale undefined-Felder gehören nicht in den Versand');
    Object.values(value).forEach(assertJson);
  }
  const target = { sendEvent(type, data) { assertJson(data); received.push({ type, data }); } };
  events.startComputer(user(1, 'Alex'), { level: 'medium', timeout: false }, target);
  events.runNextTimer();
  const shot = received.find((event) => event.type === 'hog:8ball:bot-shot').data;
  assert.equal(shot.power, 100);
  assert.equal(shot.board.balls.length, 16);
  assert.equal('callBall' in shot, false);
  assert.equal('callPocket' in shot, false);
  assert.ok(shot.shotId);
});

test('plant Computerstöße mit festem Budget und nur einem Timer-Schritt', () => {
  const events = loadEvents();
  const alex = session();
  events.startComputer(user(1, 'Alex'), { level: 'hard', timeout: true }, alex);
  assert.equal(alex.events.some((event) => event.type === 'hog:8ball:bot-shot'), false);
  events.runNextTimer();
  assert.equal(alex.events.filter((event) => event.type === 'hog:8ball:bot-shot').length, 1);
});

test('verwirft eine Planung, wenn die Computerpartie vorher endet', () => {
  const events = loadEvents();
  const alex = session();
  events.startComputer(user(1, 'Alex'), { level: 'medium', timeout: true }, alex);
  events.onUserLeft(user(1, 'Alex'));
  events.runNextTimer();
  assert.equal(alex.events.some((event) => event.type === 'hog:8ball:bot-shot'), false);
});

test('führt nie zwei Computerplanungen gleichzeitig aus', () => {
  const timers = [], context = { HOG: { game: {} }, Date, setTimeout(fn) { timers.push(fn); return { unref() {} }; } };
  const source = path.resolve(__dirname, '..', '..', 'src', 'backend', 'shared', 'pool', 'domain', 'PoolComputerQueue.js');
  vm.runInNewContext(fs.readFileSync(source, 'utf8'), context, { filename: 'PoolComputerQueue.js' });
  const games = [{ active: true }, { active: true }], advances = [], finished = [];
  const match = {
    activeComputerGameCount: () => 2,
    createComputerPlanner(game) { let steps = 0; return { advance() { advances.push(game); steps += 1; return steps === 2 ? { power: 60 } : null; } }; },
    isComputerTurn(game) { return game.active; }
  };
  const queue = context.HOG.game.createPoolPlanningQueue(match, (game) => finished.push(game));
  assert.equal(queue.enqueue(games[0]), true);
  assert.equal(queue.enqueue(games[1]), true);
  while (timers.length) { timers.shift()(); }
  assert.deepEqual(advances, [games[0], games[0], games[1], games[1]]);
  assert.deepEqual(finished, games);
});

test('leitet nur einen gültigen Zielimpuls an den Gegner weiter', () => {
  const events = loadEvents();
  const alex = session();
  const bea = session();
  startOnline(events, alex, bea);
  const before = bea.events.length;
  events.onEventReceived(user(1, 'Alex'), 'hog:8ball:aim', Object.assign({ dx: 1, dy: 0, power: 64 }, CUE), alex);
  assert.equal(bea.events.length, before + 1);
  assert.deepEqual(bea.events.at(-1), { type: 'hog:8ball:aim', data: Object.assign({ dx: 1, dy: 0, power: 64 }, CUE) });
  events.onEventReceived(user(2, 'Bea'), 'hog:8ball:aim', { dx: 1, dy: 0, power: 64 }, bea);
  assert.equal(bea.events.length, before + 1);
});
