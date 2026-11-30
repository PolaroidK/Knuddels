const assert = require('node:assert/strict');
const vm = require('node:vm');
const { parsePage, isVisible, visibleTextOccurrences } = require('./client-dom');

function assertFourKnuddelResult(html, source) {
  for (const ending of ['Sieg', 'Niederlage', 'Unentschieden', 'Aufgabe', 'Timeout']) {
    const document = parsePage(html), sent = [], fireworks = [], timers = [];
    let render;
    const context = { document, setInterval() {}, setTimeout(callback) { timers.push(callback); }, Date,
      HogFourTransport: { onState(callback) { render = callback; }, onError() {}, connect() {}, available: () => false, drop(value) { sent.push(value); }, replay() { sent.push('replay'); } },
      HogResignConfirmation: { attach() {} }, HogVictoryFireworks: { play() { fireworks.push('Ergebnis'); } }
    };
    context.window = context;
    vm.runInNewContext(source, context, { filename: 'four-knuddel-game.js' });
    const state = { id: 'result-' + ending, phase: 'active', turn: 'you', player: { nick: 'Alex', token: 1, colour: 'red' }, opponent: { nick: 'Bea', token: 2, colour: 'yellow' }, board: Array.from({ length: 6 }, () => Array(7).fill(0)), notice: '' };
    render(state);
    const board = state.board.map(row => row.slice()), moved = ['Sieg', 'Niederlage', 'Unentschieden'].includes(ending);
    if (moved) board[5][0] = ending === 'Sieg' ? 1 : 2;
    const finished = { ...state, board, phase: 'finished', winner: ending === 'Sieg' ? 'you' : ending === 'Unentschieden' ? null : 'opponent', notice: 'Eindeutiges Ergebnis: ' + ending };
    render(finished); render(finished);
    if (moved) assert.equal(isVisible(document.getElementById('result-message')), false, 'Ergebnis wartet auf die Fallanimation.');
    while (timers.length) timers.shift()();
    const result = document.getElementById('result-message');
    assert.ok(isVisible(result), ending + ': Ergebnis muss sichtbar sein.');
    assert.equal(result.textContent, finished.notice);
    assert.equal(visibleTextOccurrences(document, finished.notice), 1, ending + ': Ergebnis darf nicht doppelt erscheinen.');
    assert.equal(fireworks.length, 0, 'Die eigene Ergebnisdarstellung erhält keinen zweiten Finale-Pfad.');
    ['turn-badge', 'board-help', 'resign'].forEach((id) => assert.equal(isVisible(document.getElementById(id)), false, ending + ': ' + id));
    assert.ok(isVisible(document.getElementById('play-again')));
    ['knuddel-board', 'column-guides'].forEach((id) => {
      const board = document.getElementById(id);
      assert.ok(board.children.every((button) => button.disabled), ending + ': Keine weiteren Spielzüge.');
      board.dispatch('click', { target: board.children[0] });
    });
    assert.deepEqual(sent, []);
    document.getElementById('play-again').dispatch('click');
    assert.deepEqual(sent, ['replay']);
  }
}

module.exports = { assertFourKnuddelResult };
