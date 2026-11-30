const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const client = path.resolve(__dirname, '../../../src/client/games/knuddelkatapult/app');

function playback(withSound = false) {
  const nodes = new Map();
  function element() { return { children: [], style: {}, classList: { add() {}, remove() {}, toggle() {} },
    appendChild(child) { this.children.push(child); }, setAttribute() {}, focus() {} }; }
  const document = { createElement: element, addEventListener() {}, getElementById(id) {
    if (!nodes.has(id)) { nodes.set(id, element()); } return nodes.get(id);
  } };
  let nextFrame, launch, locked, now = 100;
  const game = { phase: 'aim', ticks: 0, used: 0, score: 0, rescued: 0,
    level: { number: 1, targets: 3, throws: 3 }, world: { time: 2, bodies: [] },
    step() { this.ticks++; this.world.time += 1 / 180; }, consumeEvents: () => [],
    launch() { this.phase = 'flight'; this.used++; return true; } };
  const noop = () => {};
  const context = vm.createContext({ document, window: {}, Client: { close: noop },
    requestAnimationFrame: callback => { nextFrame = callback; },
    HogKatapultScene: { create: () => ({ clear: noop, home: noop, figure: noop, render: noop, preview: noop, follow: noop }) },
    HogKatapultBodies: { dt: 1 / 180 }, HogKatapultMatch: { create: () => game },
    HogKatapultLevelCatalog: { list: () => [{ id: 'garden' }] }, HogKatapultLevel: { colours: ['blue', 'red', 'green'] },
    HogKatapultInput: { create: (scene, allowed, callback) => {
      launch = callback; return { values: { angle: 22, power: 0 }, cancel: noop, lock: value => { locked = value; }, focus: noop };
    } },
    HogBoardResult: { create: () => ({ hide: noop, show: noop }) },
    HogResignConfirmation: { attach: () => ({ reset: noop }) },
    HogKatapultLevelMenu: { create: () => ({ isOpen: () => false }) },
    HogKatapultProgress: { create: ready => ({ start: () => ready('garden', {}), select: noop, complete: noop }) }
  });
  context.window.Client = context.Client;
  vm.runInContext(fs.readFileSync(path.join(client, 'katapult-flight.js'), 'utf8'), context);
  context.HogKatapultFlight = context.window.HogKatapultFlight;
  document.body = { setAttribute() {}, getAttribute: () => 'knuddelkatapult' };
  context.Date = { now: () => now };
  const sounds = withSound ? require('../../support/defeat-sound').attach(context, 'knuddelkatapult') : [];
  if (withSound) { now = 2000; }
  vm.runInContext(fs.readFileSync(path.join(client, 'katapult-game.js'), 'utf8'), context);
  nextFrame(now);
  function advance(milliseconds, frames = 1) {
    for (let i = 0; i < frames; i++) { now += milliseconds / frames; nextFrame(now); }
  }
  return { sounds, game, advance, launch, replay: () => nodes.get('replay').onclick(), locked: () => locked, pause: () => nodes.get('pause').onclick() };
}

test('Ein ausdrücklicher neuer Levelversuch hat einen abschaltbaren Startton; Wiederaufnahme bleibt still',()=>{
  const f=playback(true),count=()=>f.sounds.all.filter(url=>url.includes('hog-game-start.wav')).length;
  assert.equal(count(),0);f.replay();assert.equal(count(),1);f.advance(500);f.sounds.setEnabled(false);f.replay();assert.equal(count(),1);
});

test('verlorene Level klingen nach dem Abschluss und erneut beim nächsten Versuch', () => {
  const f = playback(true); f.game.phase = 'finished'; f.game.result = 'lost'; f.advance(1); f.advance(399);
  assert.equal(f.sounds.length, 0); f.advance(1); assert.equal(f.sounds.length, 1); f.advance(500);
  f.game.phase = 'aim'; f.game.result = null; f.replay(); f.game.phase = 'finished'; f.game.result = 'lost'; f.advance(1); f.advance(400);
  assert.equal(f.sounds.length, 2);
  for (const result of ['won', 'abandoned']) { const other = playback(true); other.game.phase = 'finished'; other.game.result = result; other.advance(1); other.advance(400); assert.equal(other.sounds.length, 0); }
});

test('Flug läuft bei 30 und 60 Bildern pro Sekunde schneller mit unveränderten Physikschritten', () => {
  for (const frames of [30, 60]) {
    const value = playback(); value.launch(25, 100); value.advance(70);
    assert.equal(value.game.used, 1); assert.equal(value.locked(), true);
    value.advance(1000, frames);
    assert.ok(Math.abs(value.game.ticks - 288) <= 1);
    assert.ok(Math.abs(value.game.world.time - (2 + value.game.ticks / 180)) < 1e-10);
  }
});

test('Pause friert Flug und Abschuss ein; Fortsetzen holt keine verstrichene Zeit nach', () => {
  const value = playback(); value.launch(25, 100); value.advance(20); value.pause();
  value.advance(10000); assert.equal(value.game.used, 0); assert.equal(value.game.ticks, 0);
  value.pause(); value.advance(1); value.advance(50);
  assert.equal(value.game.used, 1);
  value.advance(1000, 60); const ticks = value.game.ticks;
  value.pause(); value.advance(10000); assert.equal(value.game.ticks, ticks);
  value.pause(); value.advance(1); assert.equal(value.game.ticks, ticks);
  value.advance(1000, 60); assert.ok(Math.abs(value.game.ticks - ticks - 288) <= 1);
});

test('Lange Einzelbilder bleiben begrenzt und die Zielphase wird nicht beschleunigt', () => {
  const value = playback(); value.advance(1000, 60);
  assert.ok(Math.abs(value.game.ticks - 180) <= 1);
  value.launch(25, 100); value.advance(70); const ticks = value.game.ticks;
  value.advance(5000); assert.ok(value.game.ticks - ticks <= 32);
});
