const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { parsePage } = require('../../support/client-dom');
function fixture(withSound = false) {
  const root = path.resolve(__dirname, '../../../src/client'), document = parsePage(fs.readFileSync(path.join(root, 'games/knuddelkaestchen/index.html'), 'utf8')), sent = [], effects = [];
  let receive, error;
  const context = { document, HogResignConfirmation: { attach() {} }, HogVictoryFireworks: { play(options) { effects.push(options); } },
    HogBoxesTransport: { onState(fn) { receive = fn; }, onError(fn) { error = fn; }, connect() {}, move(edge) { sent.push(edge); return true; }, resign() {}, replay() {} } };
  context.window = context;
  const timers = [], sounds = withSound ? require('../../support/defeat-sound').attach(context, 'knuddelkaestchen', withSound) : [];
  context.setTimeout = (work, delay) => timers.push({ work, delay });
  for (const file of ['app/hog-victory.js', 'games/knuddelkaestchen/app/knuddelkaestchen-game.js']) vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context);
  const state = { id: 'boxes', phase: 'active', size: 3, edges: [], boxes: {}, turn: 'you', moves: 0, player: { id: 'a', nick: 'Anna', colour: 'pink', score: 0 }, opponent: { id: 'b', nick: 'Ben', colour: 'blue', score: 0 } };
  return { sounds, timers, document, sent, effects, state, render: receive, error: () => error({ message: 'Erneut versuchen.' }) };
}
test('Linien- und Zugtöne folgen bestätigten Aktionen; Ausschalten verwirft auch wartende Töne', () => {
  const f = fixture({ lifecycle: true }), count = name => f.sounds.all.filter(url => url.includes('hog-' + name + '.wav')).length;
  f.render(f.state); assert.equal(count('game-start'), 1);
  const first = { ...f.state, edges: ['h-0-0'], turn: 'opponent' }; f.render(first); assert.equal(count('piece-place'), 0);
  f.sounds.setEnabled(false); f.sounds.setEnabled(true); f.timers.shift().work(); assert.equal(count('piece-place'), 0);
  const next = { ...first, edges: ['h-0-0', 'h-0-1'], turn: 'you' }; f.render(next); f.timers.shift().work();
  assert.equal(count('piece-place'), 1); assert.equal(count('turn-notification'), 1);
  f.sounds.setEnabled(false); f.render({ ...next, phase: 'finished', winner: 'opponent' }); f.sounds.setEnabled(true); f.timers.shift().work(); assert.equal(f.sounds.length, 0);
});

test('Niederlagenton folgt dem letzten Kästchengewinn, Remis bleibt still', () => {
  const f = fixture(true); f.render(f.state);
  const end = { ...f.state, phase: 'finished', winner: 'opponent', boxes: { 'b-0-0': 'b' } };
  f.render(end); assert.equal(f.sounds.length, 0); assert.equal(f.timers[0].delay, 650);
  f.timers.shift().work(); f.render(end); f.timers.shift().work(); assert.equal(f.sounds.length, 1);
  const draw = fixture(true); draw.render({ ...draw.state, phase: 'finished', winner: 'draw' }); draw.timers.shift().work(); assert.equal(draw.sounds.length, 0);
});

test('benennt alle 24 Kanten eindeutig und lässt jeweils nur eine Anfrage zu', () => {
  const f = fixture(); f.render(f.state); const lines = f.document.getElementById('board').querySelectorAll('button');
  assert.equal(new Set(lines.map(line => line.getAttribute('aria-label'))).size, 24);
  lines[0].dispatch('click'); lines[1].dispatch('click'); assert.equal(f.sent.length, 1);
  f.error(); f.document.getElementById('board').querySelector('button').dispatch('click'); assert.equal(f.sent.length, 2);
});
test('zeigt den Schluss einmal und sperrt alle Kanten auch nach Wiederaufnahme', () => {
  const f = fixture(), end = { ...f.state, phase: 'finished', winner: 'you', notice: 'Anna gewinnt.' };
  f.render(end); f.render(end);
  assert.equal(f.document.getElementById('status').hidden, true); assert.equal(f.effects.length, 1);
  assert.equal(f.document.getElementById('turn').hidden, true);
  assert.equal(f.document.getElementById('result').textContent, 'Du gewinnst die Partie!');
  assert.equal(f.effects[0].container, f.document.getElementById('result'));
  assert.ok(f.document.getElementById('board').querySelectorAll('button').every(button => button.disabled));
  assert.equal(f.document.getElementById('play-again').hidden, false);
});

test('zeigt den Bonuszug beim tatsächlichen Kästchengewinn in derselben Zuganzeige', () => {
  const f = fixture(); f.render(f.state);
  f.render({ ...f.state, boxes: { 'b-0-0': 'a' }, player: { ...f.state.player, score: 1 }, moves: 4 });
  assert.equal(f.document.getElementById('turn').textContent, 'Kästchen gewonnen – noch eine Linie wählen');
  assert.equal(f.document.getElementById('status').hidden, true);
});
