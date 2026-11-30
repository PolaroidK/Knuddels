const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { parsePage } = require('../../support/client-dom');
function fixture(withSound = false) {
  const root = path.resolve(__dirname, '../../../src/client'), document = parsePage(fs.readFileSync(path.join(root, 'games/knuddelmerkmale/index.html'), 'utf8')), sent = [], effects = [], timers = [];
  let receive;
  const context = { document, setInterval() {}, setTimeout(fn) { timers.push(fn); }, HogResignConfirmation: { attach() { return { reset() {} }; } }, HogVictoryFireworks: { play(options) { effects.push(options); } },
    HogMerkmaleTransport: { onState(fn) { receive = fn; }, onError() {}, connect() {}, choose(value) { sent.push(value); }, place() {}, resign() {}, replay() {} } };
  context.window = context;
  const sounds = withSound ? require('../../support/defeat-sound').attach(context, 'knuddelmerkmale', withSound) : [];
  for (const file of ['app/hog-victory.js', ...['slots','view','interactions'].map(name => 'games/knuddelmerkmale/app/knuddelmerkmale-' + name + '.js')]) vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context);
  let motionDone;
  if (withSound) { context.HogMerkmaleMotion = { play(before, next, done) { motionDone = done; } }; }
  const state = { id: 'traits', phase: 'choose', turn: 'you', board: Array(16).fill(null), player: { nick: 'Anna' }, opponent: { nick: 'Ben' }, legal: { type: 'choose', pieces: Array.from({ length: 16 }, (_, i) => i) } };
  return { sounds, document, effects, sent, timers, state, render: receive, finishMotion: () => motionDone() };
}
test('Figurenklang und Zugübernahme warten auf die sichtbare Vorgabe und achten auf Stummschaltung', () => {
  const f = fixture({ lifecycle: true }), count = name => f.sounds.all.filter(url => url.includes('hog-' + name + '.wav')).length;
  f.render(f.state); assert.equal(count('game-start'), 1);
  f.render({ ...f.state, phase: 'place', turn: 'opponent', last: { type: 'choose', piece: 0 } }); assert.equal(count('piece-place'), 0);
  f.sounds.setEnabled(false); f.sounds.setEnabled(true); f.finishMotion(); assert.equal(count('piece-place'), 0);
  f.render({ ...f.state, phase: 'choose', last: { type: 'place', piece: 0, field: 0 }, board: [0, ...Array(15).fill(null)] }); f.finishMotion();
  assert.equal(count('piece-place'), 1); assert.equal(count('turn-notification'), 1);
});

test('Niederlagenton folgt der letzten Figurenbewegung, ohne Sieg oder Remis zu überlagern', () => {
  const f = fixture(true); f.render(f.state);
  const end = { ...f.state, phase: 'finished', winner: 'opponent', last: { type: 'place', piece: 0, field: 0 }, board: [0, ...Array(15).fill(null)] };
  f.render(end); assert.equal(f.sounds.length, 0); f.finishMotion(); f.render(end); assert.equal(f.sounds.length, 1);
  const draw = fixture(true); draw.render({ ...draw.state, phase: 'finished', winner: 'draw' }); assert.equal(draw.sounds.length, 0);
});

test('beendet alle Handlungsaufforderungen und nutzt nur die vorhandene Ergebnisszene', () => {
  const f = fixture(); f.render(f.state);
  const labels = f.document.getElementById('selection').children.map(node => node.getAttribute('aria-label'));
  assert.equal(new Set(labels).size, 16);
  assert.ok(f.document.getElementById('selection').children.every(node => node.children.length === 1 && node.children[0].tagName === 'img'));
  f.render({ ...f.state, phase: 'finished', winner: 'you', notice: 'Anna gewinnt.' });
  assert.doesNotMatch(f.document.getElementById('phase-title').textContent, /Setze|Gib/);
  assert.equal(f.document.getElementById('selection-help').textContent, '');
  assert.ok(f.document.getElementById('selection').children.every(node => node.disabled));
  f.document.getElementById('selection').children[0].dispatch('click'); assert.equal(f.sent.length, 0);
  f.timers.forEach(fn => fn()); assert.equal(f.effects.length, 1); assert.equal(f.effects[0].container, f.document.getElementById('result'));
});
