const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
function setup() {
  const context = { window: {} }, frames = [], animations = [], errors = [];
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../../src/client/games/halma/app/halma-playback.js'), 'utf8'), context);
  const player = context.window.HogHalmaPlayback.create({
    render(state, locked) { frames.push({ state: JSON.parse(JSON.stringify(state)), locked }); },
    animate(state, event, done) { animations.push({ state: JSON.parse(JSON.stringify(state)), event, done }); },
    error(message) { errors.push(message); }
  });
  return { player, frames, animations, errors };
}
function state(seq, position, events = [], extra = {}) { return { id: 'halma-1', phase: 'active', turn: 'you', eventSeq: seq, pieces: [{ id: 'knuddel', position }], events, ...extra }; }
const first = { seq: 1, type: 'move', token: 'knuddel', from: '0:0', to: '4:0', path: ['2:0', '4:0'] };
const second = { seq: 2, type: 'move', token: 'knuddel', from: '4:0', to: '4:2', path: ['4:2'] };

test('abgewiesene Bewegung gibt den nächsten ausdrücklichen Versuch frei', () => {
  const value = setup(); let sent = 0;
  value.player.accept(state(0, '0:0'));
  assert.equal(value.player.request(() => { sent++; }), true);
  assert.equal(value.player.request(() => { sent++; }), false);
  value.player.error({ message: 'Dieses Ziel ist nicht erlaubt.' });
  assert.equal(value.player.locked(), false);
  assert.equal(value.player.request(() => { sent++; }), true);
  assert.equal(sent, 2); assert.equal(value.errors[0], 'Dieses Ziel ist nicht erlaubt.');
});

test('Fehler und unveränderte Prüfantworten unterbrechen keine laufende Bewegung', () => {
  const value = setup(); value.player.accept(state(0, '0:0'));
  value.player.accept(state(1, '4:0', [first]));
  value.player.error({ message: 'Verspätete Fehlerantwort' });
  value.player.accept(state(1, '4:0', [first]));
  assert.equal(value.player.locked(), true); assert.equal(value.animations.length, 1);
  assert.equal(value.player.request(() => {}), false);
  value.animations[0].done();
  assert.equal(value.player.locked(), false); assert.equal(value.animations.length, 1);
});

test('neuere Zustände warten und übersprungene Zwischenstände behalten jede Sprungstrecke', () => {
  const value = setup(); value.player.accept(state(0, '0:0'));
  value.player.accept(state(1, '4:0', [first]));
  value.player.accept(state(2, '4:2', [first, second]));
  assert.equal(value.animations.length, 1);
  assert.equal(value.animations[0].state.pieces[0].position, '0:0');
  value.animations[0].done();
  assert.equal(value.animations.length, 2); assert.equal(value.animations[1].state.pieces[0].position, '4:0');
  value.animations[1].done(); assert.equal(value.frames.at(-1).state.pieces[0].position, '4:2');
  assert.equal(value.player.accept(state(1, '4:0', [first])), false);
  const skipped = setup(); skipped.player.accept(state(0, '0:0'));
  skipped.player.accept(state(2, '4:2', [first, second]));
  assert.equal(skipped.animations[0].event.path.length, 2);
  skipped.animations[0].done(); skipped.animations[1].done();
  assert.equal(skipped.frames.at(-1).state.pieces[0].position, '4:2');
});

test('Endzustand wird erst nach der letzten Bewegung entsperrt sichtbar', () => {
  const value = setup(); value.player.accept(state(0, '0:0'));
  value.player.accept(state(1, '4:0', [first], { phase: 'finished', winner: 'you' }));
  assert.equal(value.frames.at(-1).locked, true);
  value.animations[0].done();
  assert.equal(value.frames.at(-1).locked, false); assert.equal(value.frames.at(-1).state.phase, 'finished');
  assert.equal(value.player.request(() => {}), false);
});

test('Sendefehler und vollständige Wiederaufnahme erzeugen keinen automatischen zweiten Zug', () => {
  const value = setup(); let sent = 0;
  value.player.accept(state(0, '0:0'));
  assert.equal(value.player.request(() => { sent++; return false; }), false);
  assert.equal(value.player.locked(), false);
  value.player.request(() => { sent++; });
  value.player.accept(state(0, '0:0'));
  assert.equal(value.player.locked(), false); assert.equal(sent, 2);
});
