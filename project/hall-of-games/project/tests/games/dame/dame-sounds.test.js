const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createElement } = require('../../support/client-dom');
const root = path.resolve(__dirname, '../../../src/client');
const run = (file, context) => vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context);

test('Dame koppelt Schlagen an die Entnahme und Setzen an das Ende der Bewegung', () => {
  for (const capture of [null, 4]) {
    const played = [], timers = [], board = createElement('div'), cells = [0, 4, 9];
    board.getBoundingClientRect = () => ({ left: 0, top: 0 });
    for (const square of cells) {
      const cell = createElement('button'), piece = createElement('img'); cell.setAttribute('data-square', square); piece.className = 'dame-knuddel';
      cell.getBoundingClientRect = () => ({ left: square, top: square, width: 60, height: 60 }); cell.appendChild(piece); board.appendChild(cell);
    }
    const context = { document: { createElement }, window: { HogSound: { play: name => played.push(name), cue: name => () => played.push(name) }, setTimeout: fn => timers.push(fn) }, requestAnimationFrame: fn => fn() };
    run('games/dame/app/dame-motion.js', context);
    const previous = { id: 'd1', board: [1], last: null }, next = { id: 'd1', player: { side: 1, colour: 'blue' }, opponent: { colour: 'red' }, last: { from: 0, to: 9, capture } };
    context.window.HogDameMotion.play(board, previous, next, () => {});
    assert.deepEqual(played, capture === null ? [] : ['piece-capture']);
    timers.shift()(); assert.deepEqual(played, [capture === null ? 'piece-place' : 'piece-capture']);
    context.window.HogDameMotion.play(board, next, next, () => {}); assert.equal(played.length, 1);
  }
});
