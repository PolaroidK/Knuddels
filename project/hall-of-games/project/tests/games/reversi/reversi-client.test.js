const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parsePage, createElement } = require('../../support/client-dom');
const root = path.resolve(__dirname, '../../../src/client');
function fixture(withSound = false) {
  const document = parsePage(fs.readFileSync(path.join(root, 'games/reversi/index.html'), 'utf8'));
  const table = document.querySelector('.reversi-table'); table.clientWidth = 500; table.clientHeight = 500;
  document.createDocumentFragment = () => createElement('fragment');
  let receive, error; const timers = [];
  const context = { document, addEventListener() {}, setTimeout(fn) { timers.push(fn); },
    getComputedStyle: () => ({ paddingLeft: '0', paddingRight: '0', paddingTop: '0', paddingBottom: '0' }),
    HogResignConfirmation: { attach() {} },
    HogReversiTransport: { onState(fn) { receive = fn; }, onError(fn) { error = fn; }, connect() {}, move() {}, resign() {}, replay() {}, lobby() {}, close() {} } };
  context.window = context;
  const sounds = withSound ? require('../../support/defeat-sound').attach(context, 'reversi', withSound) : [];
  for (const file of ['app/game-notice.js', 'games/reversi/app/reversi-game.js']) vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context);
  const board = Array.from({ length: 8 }, () => Array(8).fill(0));
  board[3][3] = 2; board[3][4] = 1; board[4][3] = 1; board[4][4] = 2;
  const state = { id: 'r1', phase: 'active', turn: 'you', board, player: { nick: 'Anna', colour: 'pink', score: 2 }, opponent: { nick: 'Jona (KI)', colour: 'green', score: 2 }, legalMoves: [{ row: 2, column: 3, flips: 1 }] };
  return { sounds, document, state, render: receive, error, finishAnimation() { timers.shift()(); }, el: id => document.getElementById(id) };
}
test('Start, Zugwechsel, Setzen und Fehler folgen dem sichtbaren Ablauf und dem Tonschalter', () => {
  const f = fixture({ lifecycle: true }), count = name => f.sounds.all.filter(url => url.includes('hog-' + name + '.wav')).length;
  f.render(f.state); f.render(f.state); assert.equal(count('game-start'), 1);
  const board = f.state.board.map(row => row.slice()); board[2][3] = 1;
  f.render({ ...f.state, turn: 'opponent', board }); assert.equal(count('piece-place'), 0);
  f.sounds.setEnabled(false); f.sounds.setEnabled(true); f.finishAnimation(); assert.equal(count('piece-place'), 0);
  const answer = board.map(row => row.slice()); answer[2][4] = 2;
  f.render({ ...f.state, board: answer, turn: 'you' }); f.finishAnimation();
  assert.equal(count('piece-place'), 1); assert.equal(count('turn-notification'), 1);
  f.error({ message: 'Ungültiger Zug' }); assert.equal(count('action-error'), 1);
  f.sounds.setEnabled(false); f.error({ message: 'Stumm' }); assert.equal(count('action-error'), 1);
});

test('Niederlagenton wartet auf das letzte Umdrehen und bleibt bei Remis still', () => {
  const f = fixture(true); f.render(f.state);
  const board = f.state.board.map(row => row.slice()); board[2][3] = 2; board[3][3] = 2;
  const end = { ...f.state, phase: 'finished', winner: 'opponent', board, legalMoves: [] };
  f.render(end); assert.equal(f.sounds.length, 0); f.finishAnimation();
  f.render(end); assert.equal(f.sounds.length, 1);
  const draw = fixture(true); draw.render({ ...draw.state, phase: 'finished', winner: 'draw' }); assert.equal(draw.sounds.length, 0);
});

test('zeigt Passen, Fehler und Sitzungswarnungen jeweils ohne konkurrierenden Zugtext', () => {
  const f = fixture(); f.render(f.state);
  assert.equal(f.el('computer-name').textContent, 'Jona (KI)');
  f.render({ ...f.state, notice: 'Jona muss passen. Du setzt erneut.' });
  assert.equal(f.el('turn').textContent, 'Jona muss passen. Du setzt erneut.');
  assert.equal(f.el('status').textContent, '');
  f.error({ message: 'Dieser Zug ist nicht erlaubt.' });
  assert.equal(f.el('turn').hidden, true); assert.equal(f.el('status').textContent, 'Dieser Zug ist nicht erlaubt.');
  f.render({ ...f.state, notice: 'Die Hall of Games startet gleich neu.' });
  assert.equal(f.el('turn').hidden, false);
  assert.equal(f.el('turn').textContent, 'Die Hall of Games startet gleich neu.');
  assert.equal(f.el('status').textContent, '');
});
test('entfernt beim Aufgabeabschluss die Zuganzeige und sperrt sämtliche Brettfelder', () => {
  const f = fixture(); f.render(f.state);
  f.render({ ...f.state, phase: 'finished', winner: 'opponent', endReason: 'resigned', legalMoves: [] });
  assert.equal(f.el('turn').hidden, true); assert.equal(f.el('status').textContent, '');
  assert.equal(f.el('result').hidden, false);
  assert.match(f.el('result').textContent, /Aufgegeben/);
  assert.equal(f.document.querySelectorAll('#result').length, 1);
  assert.ok(f.el('board').querySelectorAll('button').every(node => node.disabled));
  assert.equal(f.el('resign').hidden, true); assert.equal(f.el('lobby').hidden, false);
});

test('zeigt das reguläre Ergebnis erst nach dem letzten gesetzten und umgedrehten Knuddel', () => {
  const f = fixture(); f.render(f.state);
  const board = f.state.board.map(row => row.slice()); board[2][3] = 1; board[3][3] = 1;
  f.render({ ...f.state, board, phase: 'finished', winner: 'you', endReason: 'completed', legalMoves: [] });
  assert.equal(f.el('result').hidden, true);
  assert.equal(f.el('replay').disabled, true);
  f.finishAnimation();
  assert.equal(f.el('result').hidden, false);
  assert.equal(f.el('replay').disabled, false);
  assert.equal(f.el('board').querySelectorAll('button').some(node => !node.disabled), false);
});
