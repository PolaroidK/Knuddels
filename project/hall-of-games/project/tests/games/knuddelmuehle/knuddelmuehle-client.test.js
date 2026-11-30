const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parsePage, createElement } = require('../../support/client-dom');
const root = path.resolve(__dirname, '../../../src/client');
function fixture(withSound = false) {
  const document = parsePage(fs.readFileSync(path.join(root, 'games/knuddelmuehle/index.html'), 'utf8'));
  function methods(node) { node.removeChild = child => child.remove(); node.removeAttribute = name => { delete node.attributes[name]; }; return node; }
  document.createElement = tag => methods(createElement(tag));
  const stage = document.getElementById('board').parentNode; stage.clientWidth = 500; stage.clientHeight = 500;
  const timers = []; let receive, error; const actions = [];
  const context = { document, addEventListener() {}, setInterval() {}, setTimeout(fn) { timers.push(fn); }, requestAnimationFrame(fn) { fn(); },
    HogResignConfirmation: { attach() {} }, HogMuehleTransport: { onState(fn) { receive = fn; }, onError(fn) { error = fn; },
      connect() {}, place(point) { actions.push(['place', point]); }, move(from, to) { actions.push(['move', from, to]); }, capture(point) { actions.push(['capture', point]); } } };
  context.window = context;
  const sounds = withSound ? require('../../support/defeat-sound').attach(context, 'knuddelmuehle', withSound) : [];
  for (const file of ['app/game-notice.js', 'games/knuddelmuehle/app/knuddelmuehle-points.js', 'games/knuddelmuehle/app/knuddelmuehle-motion.js', 'games/knuddelmuehle/app/knuddelmuehle-game.js']) vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context);
  const state = { id: 'm1', phase: 'active', turn: 'you', moves: 0, board: Array(24).fill(0), mills: [],
    legal: { type: 'place', points: Array.from({ length: 24 }, (_, index) => index) },
    player: { token: 1, nick: 'Anna', colour: 'pink', toPlace: 9, onBoard: 0 },
    opponent: { token: 2, nick: 'Ari (KI)', colour: 'green', toPlace: 9, onBoard: 0 } };
  return { sounds, document, state, actions, render: receive, error, el: id => document.getElementById(id),
    click(point) { document.getElementById('board').querySelector('[data-point="' + point + '"]').dispatch('click'); },
    complete() { timers.shift()(); }, flush() { while (timers.length) timers.shift()(); } };
}
test('Der persönliche Sieg erklingt erst im sichtbaren Abschluss',async()=>{const f=fixture({lifecycle:true});f.render(f.state);f.render({...f.state,phase:'finished',winner:'you',legal:{type:'none'}});f.flush();assert.equal(f.sounds.wins.length,1);});

test('Setzen und Schlagen verwenden getrennte Töne am Ende der Bewegung und bleiben abschaltbar', () => {
  const f = fixture({ lifecycle: true }), count = name => f.sounds.all.filter(url => url.includes('hog-' + name + '.wav')).length;
  f.render(f.state); assert.equal(count('game-start'), 1);
  const board = f.state.board.slice(); board[0] = 1;
  const placed = { ...f.state, board, moves: 1, last: { from: null, to: 0 }, turn: 'opponent' };
  f.render(placed); assert.equal(count('piece-place'), 0); f.flush(); assert.equal(count('piece-place'), 1);
  f.sounds.setEnabled(false); f.render({ ...placed, board: f.state.board.slice(), moves: 2, last: { removed: 0 }, turn: 'you' }); f.flush(); f.sounds.setEnabled(true);
  assert.equal(count('piece-capture'), 0); f.error({ message: 'Ungültiger Zug' }); assert.equal(count('action-error'), 1);
});

test('Niederlagenton wartet auf das letzte Entfernen und bleibt bei Remis still', () => {
  const f = fixture(true), board = f.state.board.slice(); board[0] = 2;
  f.render({ ...f.state, board }); f.flush();
  const end = { ...f.state, phase: 'finished', winner: 'opponent', board: f.state.board.slice(), moves: 1, last: { removed: 0 }, legal: { type: 'none', points: [] } };
  f.render(end); assert.equal(f.sounds.length, 0); f.flush(); f.render(end); assert.equal(f.sounds.length, 1);
  const draw = fixture(true); draw.render({ ...draw.state, phase: 'finished', winner: 'draw', legal: { type: 'none' } }); draw.flush(); assert.equal(draw.sounds.length, 0);
});

test('beschriftet alle 24 Punkte eindeutig und führt eine einzige kurze Phasenanzeige', () => {
  const f = fixture(); f.render(f.state);
  const labels = f.el('board').children.map(point => point.getAttribute('aria-label'));
  assert.equal(new Set(labels).size, 24);
  assert.equal(f.el('turn').textContent, 'Knuddel setzen');
  assert.equal(f.el('status').textContent, ''); assert.equal(f.el('hint').hidden, true);
  assert.equal(f.el('timer').hidden, true);
  f.render({ ...f.state, legal: { type: 'fly', moves: { 0: [1, 2] } } });
  assert.equal(f.el('turn').textContent, 'Knuddel zum Springen wählen');
  f.click(0); assert.equal(f.el('turn').textContent, 'Sprungziel wählen');
  f.render({ ...f.state, legal: { type: 'remove', points: [1] } });
  assert.equal(f.el('turn').textContent, 'Gegnerischen Knuddel entfernen');
  f.error({ message: 'Dieser Punkt ist nicht erlaubt.' });
  assert.equal(f.el('turn').textContent, 'Dieser Punkt ist nicht erlaubt.');
  assert.equal(f.el('status').textContent, '');
});
test('sperrt die Setzanimation und verarbeitet die nächste Nachricht erst nach ihrem Ende', () => {
  const f = fixture(); f.render(f.state);
  f.click(0); f.click(0);
  assert.deepEqual(f.actions, [['place', 0]]);
  assert.ok(f.el('board').children.every(point => point.disabled));
  const board = f.state.board.slice(); board[0] = 1;
  f.render({ ...f.state, moves: 1, board, turn: 'opponent', legal: null, last: { from: null, to: 0, removed: null } });
  assert.ok(f.el('board').children.every(point => point.disabled)); f.click(1);
  assert.equal(f.actions.length, 1);
  const next = board.slice(); next[2] = 2;
  f.render({ ...f.state, moves: 2, board: next, last: { from: null, to: 2, removed: null } });
  assert.equal(f.el('board').querySelector('[data-point="2"]').children.length, 0);
  f.flush();
  assert.equal(f.el('board').querySelector('[data-point="2"]').children.length, 1);
  assert.equal(f.el('board').querySelector('[data-point="1"]').disabled, false);
});
test('wartet beim letzten Entfernen mit Ergebnis und Lobbyaktion auf die Bewegung', () => {
  const f = fixture(); f.state.board[1] = 2; f.render(f.state);
  const board = f.state.board.slice(); board[1] = 0;
  f.render({ ...f.state, board, phase: 'finished', winner: 'you', reason: 'Weniger als drei Knuddel', moves: 1, legal: null, last: { from: null, to: null, removed: 1 } });
  assert.equal(f.el('board-result').hidden, true); assert.equal(f.el('replay').disabled, true);
  assert.equal(f.el('turn').hidden, true);
  f.flush();
  assert.equal(f.el('board-result').hidden, false); assert.equal(f.el('replay').disabled, false);
  assert.equal(f.el('board').querySelectorAll('.muehle-moving-token').length, 0);
  assert.equal(f.el('board').parentNode.className, 'muehle-arena');
  assert.ok(f.el('board').children.every(point => point.disabled));
});
