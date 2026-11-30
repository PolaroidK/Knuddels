const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parsePage } = require('../../support/client-dom');
const root = path.resolve(__dirname, '../../../src/client');
function fixture(coarse = false, withSound = false) {
  const document = parsePage(fs.readFileSync(path.join(root, 'games/four-knuddel/index.html'), 'utf8'));
  let receive, error; const timers = [], intervals = [], drops = [];
  const context = { document, setInterval(fn) { intervals.push(fn); }, setTimeout(fn) { timers.push(fn); },
    matchMedia: () => ({ matches: coarse }), HogResignConfirmation: { attach() {} },
    HogFourTransport: { onState(fn) { receive = fn; }, onError(fn) { error = fn; }, available: () => false,
      connect() {}, drop(column) { drops.push(column); return true; } } };
  context.window = context;
  const sounds = withSound ? require('../../support/defeat-sound').attach(context, 'four-knuddel', withSound) : [];
  for (const file of ['app/game-notice.js', 'games/four-knuddel/app/four-knuddel-game.js']) vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context);
  const board = Array.from({ length: 6 }, () => Array(7).fill(0));
  const state = { id: 'f1', phase: 'active', turn: 'you', board,
    player: { nick: 'Anna', colour: 'pink', token: 1 }, opponent: { nick: 'Ari (KI)', colour: 'green', token: 2 } };
  const el = id => document.getElementById(id);
  return { sounds, document, state, render: receive, error, drops, el,
    click(column) { el('column-guides').dispatch('click', { target: el('column-guides').children[column] }); },
    finishAnimation() { timers.shift()(); }, tick() { intervals.forEach(fn => fn()); } };
}
test('Der persönliche Sieg erklingt erst im sichtbaren Abschluss',async()=>{const f=fixture(false,{lifecycle:true});f.render(f.state);f.render({...f.state,phase:'finished',winner:'you'});assert.equal(f.sounds.wins.length,1);f.render({...f.state,phase:'finished',winner:'you'});assert.equal(f.sounds.wins.length,1);});

test('Start und Zugübernahme sind einmalig; der Setzton wartet auf die Landung und bleibt stumm schaltbar', () => {
  const f = fixture(false, { lifecycle: true }), count = name => f.sounds.all.filter(url => url.includes('hog-' + name + '.wav')).length;
  f.render(f.state); assert.equal(count('game-start'), 1);
  const board = f.state.board.map(row => row.slice()); board[5][0] = 2;
  f.render({ ...f.state, turn: 'opponent', board }); assert.equal(count('piece-place'), 0); f.finishAnimation(); assert.equal(count('piece-place'), 1);
  f.sounds.setEnabled(false); board[5][1] = 1; f.render({ ...f.state, board }); f.finishAnimation(); f.tick();
  assert.equal(count('piece-place'), 1); assert.equal(count('turn-notification'), 0);
});

test('Niederlagenton wartet auf den letzten Einwurf und erklingt einmal', () => {
  const f = fixture(false, true); f.render(f.state);
  const board = f.state.board.map(row => row.slice()); board[5][0] = 2;
  const end = { ...f.state, phase: 'finished', winner: 'opponent', board };
  f.render(end); f.tick(); assert.equal(f.sounds.length, 0);
  f.finishAnimation(); f.tick(); f.render(end); assert.equal(f.sounds.length, 1);
  const draw = fixture(false, true); draw.render({ ...draw.state, phase: 'finished', winner: null }); assert.equal(draw.sounds.length, 0);
});

test('Touch wählt zuerst eine Vorschau und verhindert doppelte Einwürfe bis zur Antwort', () => {
  const f = fixture(true); f.render(f.state); f.click(2);
  assert.equal(f.drops.length, 0);
  assert.equal(f.el('column-guides').children[2].getAttribute('aria-pressed'), 'true');
  assert.equal(f.el('board-help').hidden, false);
  assert.equal(f.el('knuddel-board').querySelectorAll('.preview-knuddel').length, 1);
  f.click(2); f.click(2);
  assert.deepEqual(f.drops, [2]);
  assert.equal(f.el('board-help').hidden, true);
  assert.ok(f.el('column-guides').children.every(button => button.disabled));
  f.error({ message: 'Verbindung unterbrochen.' }); f.tick();
  assert.equal(f.el('turn-badge').hidden, true);
  assert.equal(f.el('match-status').hidden, false);
});
test('volle Spalten bleiben gesperrt und liefern keine Einwürfe oder Vorschau', () => {
  const f = fixture(true); f.state.board.forEach((row, index) => { row[0] = index % 2 + 1; }); f.render(f.state);
  f.click(0);
  assert.equal(f.drops.length, 0);
  assert.equal(f.el('column-guides').children[0].disabled, true);
  assert.equal(f.el('knuddel-board').querySelectorAll('.preview-knuddel').length, 0);
});
test('wartet mit Ergebnis und Neuspiel bis der letzte Knuddel gefallen ist', () => {
  const f = fixture(); f.render(f.state);
  const board = f.state.board.map(row => row.slice()); board[5][2] = 1;
  f.render({ ...f.state, board, phase: 'finished', winner: 'you', winning: [{ row: 5, column: 2 }] });
  assert.equal(f.el('result-card').hidden, true);
  assert.equal(f.el('turn-badge').hidden, true);
  assert.ok(f.el('knuddel-board').querySelectorAll('button').every(button => button.disabled));
  f.finishAnimation();
  assert.equal(f.el('result-card').hidden, false);
  assert.equal(f.el('knuddel-board').querySelectorAll('.placed').length, 0);
  assert.equal(f.el('resign').hidden, true);
});
