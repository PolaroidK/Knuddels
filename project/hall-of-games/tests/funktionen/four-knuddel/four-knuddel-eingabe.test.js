// Spieleigene 4-Knuddel-Bedienung: Touch-Vorschau vor dem Einwurf und gesperrte volle Spalten.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parsePage } = require('../../hilfen/client-dom');

const root = path.resolve(__dirname, '../../../src/client');

function client() {
  const document = parsePage(fs.readFileSync(path.join(root, 'games/four-knuddel/index.html'), 'utf8'));
  let render; const drops = [];
  const context = { document, setInterval() {}, setTimeout() {}, matchMedia: () => ({ matches: true }), HogResignConfirmation: { attach() {} },
    HogFourTransport: { onState(fn) { render = fn; }, onError() {}, available: () => false, connect() {}, drop(column) { drops.push(column); return true; } } };
  context.window = context;
  for (const file of ['app/game-notice.js', 'games/four-knuddel/app/four-knuddel-game.js']) vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file });
  const board = Array.from({ length: 6 }, () => Array(7).fill(0));
  const state = { id: 'f1', phase: 'active', turn: 'you', board, player: { nick: 'Anna', colour: 'pink', token: 1 }, opponent: { nick: 'Ari', colour: 'green', token: 2 } };
  const el = id => document.getElementById(id);
  return { state, render, drops, el, click: column => el('column-guides').dispatch('click', { target: el('column-guides').children[column] }) };
}

test('Touch zeigt zuerst eine Vorschau, wirft beim zweiten Tippen genau einmal ein und sperrt volle Spalten', () => {
  const f = client(); f.render(f.state); f.click(2);
  assert.equal(f.drops.length, 0);
  assert.equal(f.el('knuddel-board').querySelectorAll('.preview-knuddel').length, 1);
  f.click(2); f.click(2);
  assert.deepEqual(f.drops, [2]);
  assert.ok(f.el('column-guides').children.every(button => button.disabled));
  const full = client(); full.state.board.forEach((row, index) => { row[0] = index % 2 + 1; }); full.render(full.state); full.click(0);
  assert.equal(full.drops.length, 0); assert.equal(full.el('column-guides').children[0].disabled, true);
  assert.equal(full.el('knuddel-board').querySelectorAll('.preview-knuddel').length, 0);
});
