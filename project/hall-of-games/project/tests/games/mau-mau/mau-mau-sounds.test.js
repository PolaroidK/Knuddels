const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../../../src/client');
const run = (file, context) => vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context);

test('Mau-Mau spielt nur bestätigte Kartenänderungen; Zugfreigabe wartet auf die letzte Animation', () => {
  const played = [], ready = [], timers = [], image = { classList: { add() {} } };
  const context = { window: { HogSound: { preload() {}, play: name => played.push(name) }, HogGameSounds: { create: () => ({ pause() {}, update: state => ready.push(state) }) } },
    document: { querySelectorAll: () => [], querySelector: () => image, getElementById: () => image }, setTimeout: (fn, delay) => timers.push({ fn, delay }) };
  run('games/mau-mau/app/mau-mau-motion.js', context);
  const state = (top, count) => ({ id: 'm1', phase: 'active', top: { id: top }, turn: 'you', player: { id: 'me', hand: [] }, players: [{ id: 'me', handCount: count }], currentSuit: 'H' });
  const receive = context.window.HogMauMauMotion.connect(() => {});
  receive(state('H-9', 5)); timers.shift().fn();
  assert.equal(ready.length, 1); assert.deepEqual(played, []);
  receive(state('H-8', 4)); receive(state('H-8', 6));
  assert.deepEqual(played, ['card-play']); assert.equal(ready.length, 1);
  timers.shift().fn(); assert.deepEqual(played, ['card-play', 'card-draw']); assert.equal(ready.length, 1);
  timers.shift().fn(); assert.equal(ready.length, 2);
  receive(state('H-8', 6)); timers.shift().fn(); assert.deepEqual(played, ['card-play', 'card-draw']);
});

test('meldet die Niederlage erst nach der Animation der letzten gegnerischen Karte', () => {
  const ready = [], timers = [], image = { classList: { add() {} } };
  const context = { window: { HogSound: { preload() {}, play() {} }, HogGameSounds: { create: () => ({ pause() {}, update: state => ready.push(state) }) } },
    document: { querySelectorAll: () => [], querySelector: () => image, getElementById: () => image }, setTimeout: fn => timers.push(fn) };
  run('games/mau-mau/app/mau-mau-motion.js', context);
  const receive = context.window.HogMauMauMotion.connect(() => {});
  const initial = { id: 'm1', phase: 'active', top: { id: 'H-9' }, turn: 'opponent', player: { id: 'me', hand: [] }, players: [{ id: 'me', handCount: 4 }, { id: 'other', handCount: 1 }], currentSuit: 'H' };
  receive(initial); timers.shift()();
  receive({ ...initial, phase: 'finished', winner: 'opponent', top: { id: 'H-8' }, players: [{ id: 'me', handCount: 4 }, { id: 'other', handCount: 0 }] });
  assert.equal(ready.at(-1).active, true);
  timers.shift()();
  assert.equal(ready.at(-1).active, false);
  assert.equal(ready.at(-1).outcome, 'lost');
  receive({...initial,id:'won',phase:'finished',winner:'you'});timers.shift()();assert.equal(ready.at(-1).outcome,'won');
});
