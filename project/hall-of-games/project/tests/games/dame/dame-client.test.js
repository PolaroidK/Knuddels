const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parsePage, createElement } = require('../../support/client-dom');
const root = path.resolve(__dirname, '../../../src/client');
function fixture() {
  const document = parsePage(fs.readFileSync(path.join(root, 'games/dame/index.html'), 'utf8'));
  const bounds = () => ({ left: 0, top: 0, width: 60, height: 60 });
  document.getElementById('board').getBoundingClientRect = bounds;
  document.createElement = tag => Object.assign(createElement(tag), { getBoundingClientRect: bounds });
  let receive, error; const timers = [], soundStates = [];
  const context = { document, setInterval() {}, setTimeout(fn) { timers.push(fn); }, requestAnimationFrame(fn) { fn(); },
    HogGameSounds: { create: () => ({ pause() {}, update: state => soundStates.push(state) }) },
    HogResignConfirmation: { attach() {} }, HogDameTransport: { onState(fn) { receive = fn; }, onError(fn) { error = fn; }, connect() {}, move() {} } };
  context.window = context;
  for (const file of ['app/game-notice.js', 'games/dame/app/dame-motion.js', 'games/dame/app/dame-game.js']) vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context);
  const board = Array(64).fill(0); board[41] = 1; board[34] = -1; board[20] = -1;
  const state = { id: 'd1', phase: 'active', turn: 'you', forcedFrom: null, last: null, board,
    player: { side: 1, nick: 'Anna', colour: 'pink', pieces: 1, kings: 0 },
    opponent: { side: -1, nick: 'Ari (KI)', colour: 'green', pieces: 2, kings: 0 }, legal: [{ from: 41, to: 27, capture: 34 }] };
  return { document, state, soundStates, render: receive, error, el: id => document.getElementById(id), complete() { timers.shift()(); } };
}
test('animiert auch den ersten Zug und sperrt alte Ziele während der Schlagbewegung', () => {
  const f = fixture(); f.render(f.state);
  assert.equal(f.el('turn').textContent, 'Schlagen ist Pflicht');
  assert.equal(f.el('timer').hidden, true);
  const board = f.state.board.slice(); board[41] = 0; board[34] = 0; board[27] = 1;
  f.render({ ...f.state, board, forcedFrom: 27, last: { from: 41, to: 27, capture: 34 }, legal: [{ from: 27, to: 13, capture: 20 }] });
  assert.equal(f.el('board').querySelectorAll('.dame-moving-knuddel').length, 1);
  assert.ok(f.el('board').querySelectorAll('button').every(tile => tile.disabled));
  assert.equal(f.el('turn').textContent, 'Mit diesem Knuddel weiterschlagen');
  f.complete();
  assert.equal(f.el('board').querySelectorAll('.dame-moving-knuddel').length, 0);
  assert.equal(f.el('board').querySelector('[data-square="27"]').disabled, false);
  assert.equal(f.el('board').querySelectorAll('.dame-target').length, 1);
});
test('zeigt die Krone und genau ein Ergebnis erst nach der Schlussbewegung', () => {
  const f = fixture(); f.render(f.state);
  const board = Array(64).fill(0); board[1] = 2;
  f.render({ ...f.state, board, phase: 'finished', winner: 'you', legal: [], last: { from: 41, to: 1, capture: null, crowned: true } });
  assert.equal(f.el('board-status').hidden, true);
  assert.equal(f.el('replay').disabled, true);
  assert.equal(f.el('turn').hidden, true);
  f.complete();
  assert.equal(f.el('board-status').hidden, false);
  assert.equal(f.el('board-status').textContent, 'Du gewinnst!');
  assert.equal(f.soundStates.at(-1).outcome,'won');
  assert.equal(f.el('replay').disabled, false);
  assert.equal(f.el('board').querySelectorAll('.dame-king').length, 1);
  assert.match(f.el('board').querySelector('.dame-king').src, /knuddel-pink-king\.png/);
  assert.ok(f.el('board').querySelectorAll('button').every(tile => tile.disabled));
});
test('Fehler ersetzen den Zughinweis und eine neue Zustandsmeldung stellt ihn wieder her', () => {
  const f = fixture(); f.render(f.state); f.error({ message: 'Dieser Zug ist nicht erlaubt.' });
  assert.equal(f.el('turn').hidden, true); assert.equal(f.el('hint').hidden, false);
  f.render({ ...f.state, notice: 'Die Hall of Games startet gleich neu.' });
  assert.equal(f.el('hint').hidden, true); assert.equal(f.el('turn').hidden, false);
  assert.equal(f.el('turn').textContent, 'Die Hall of Games startet gleich neu.');
});

test('meldet eine Niederlage erst nach der abschließenden Schlagbewegung an den Soundvertrag', () => {
  const f = fixture(); f.render(f.state);
  const board = f.state.board.slice(); board[34] = 0; board[41] = 0; board[48] = -1;
  f.render({ ...f.state, board, phase: 'finished', winner: 'opponent', legal: [], last: { from: 34, to: 48, capture: 41 } });
  assert.equal(f.soundStates.at(-1).active, true);
  f.complete();
  assert.equal(f.soundStates.at(-1).active, false);
  assert.equal(f.soundStates.at(-1).outcome, 'lost');
});
