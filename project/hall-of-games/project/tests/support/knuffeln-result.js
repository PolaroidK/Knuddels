const assert = require('node:assert/strict');
const vm = require('node:vm');
const { parsePage, isVisible, visibleTextOccurrences } = require('./client-dom');

function assertKnuffelnResult(html, source, scorecards) {
  const cases = [
    { title: 'Gewonnen hat Alex mit 55 Punkten', ranking: [{ id: '1', nick: 'Alex', total: 55 }, { id: '2', nick: 'Bea', total: 40 }] },
    { title: 'Gewonnen hat Bea mit 55 Punkten', ranking: [{ id: '2', nick: 'Bea', total: 55 }, { id: '1', nick: 'Alex', total: 40 }] },
    { title: 'Unentschieden zwischen Alex und Bea mit 55 Punkten', ranking: [{ id: '1', nick: 'Alex', total: 55 }, { id: '2', nick: 'Bea', total: 55 }] },
    { title: 'Gewonnen hat Bea mit 40 Punkten', ranking: [{ id: '1', nick: 'Alex', total: 55, resigned: true }, { id: '2', nick: 'Bea', total: 40 }] },
    { title: 'Partie beendet', ranking: [{ id: '1', nick: 'Alex', resigned: true }, { id: '2', nick: 'Bea', resigned: true }] }
  ];
  for (const mobile of [false, true]) {
    for (const ending of cases) {
      const document = parsePage(html), sent = [], fireworks = [];
      let render;
      const context = { document, Image: function () { this.complete = true; }, innerWidth: mobile ? 390 : 1280,
        matchMedia: () => ({ matches: mobile }), addEventListener() {},
        HogKnuffelnTransport: { connect() {}, onState(callback) { render = callback; }, onError() {}, roll() { sent.push('roll'); }, score() { sent.push('score'); }, replay() { sent.push('replay'); } },
        HogResignConfirmation: { attach() {} }, HogDiceRoll: { show() {} }, HogVictoryFireworks: { play() { fireworks.push('Ergebnis'); } }
      };
      context.window = context;
      vm.runInNewContext(scorecards, context, { filename: 'knuffeln-scorecards.js' });
      vm.runInNewContext(source, context, { filename: 'knuffeln-game.js' });
      const players = [{ id: '1', nick: 'Alex' }, { id: '2', nick: 'Bea' }].map((player) => ({ ...player, card: { ones: 3, threeOfKind: 10 }, result: { upper: 3, bonus: 0, total: 13 } }));
      const state = { id: 'finished', phase: 'active', turn: 'you', turnId: '1', turnNick: 'Alex', player: players[0], players,
        categories: [{ id: 'ones', label: 'Einser', group: 'Oben' }, { id: 'threeOfKind', label: 'Dreierpasch', group: 'Unten' }],
        candidates: {}, rolls: 1, dice: [1, 2, 3, 4, 5], held: [0], ranking: [], notice: ''
      };
      render(state);
      const finished = { ...state, phase: 'finished', ranking: ending.ranking };
      render(finished); render(finished);
      const title = document.getElementById('finish-title');
      assert.ok(isVisible(title), 'Knuffeln-Ergebnis muss sichtbar bleiben.');
      assert.equal(title.textContent, ending.title);
      assert.equal(visibleTextOccurrences(document, ending.title), 1, 'Knuffeln-Ergebnis darf nicht doppelt erscheinen.');
      assert.equal(fireworks.length, 0, 'Die eigene Knuffeln-Ergebnisszene erhält keinen zweiten Finale-Pfad.');
      assert.equal(isVisible(document.getElementById('resign')), false);
      const roll = document.getElementById('roll'); assert.equal(roll.disabled, true); roll.dispatch('click');
      document.getElementById('scorecards').querySelectorAll('.score-row').filter((node) => node.tagName === 'button').forEach((button) => assert.equal(button.disabled, true));
      document.getElementById('dice').children.forEach((button) => assert.equal(button.disabled, true));
      assert.deepEqual(sent, []);
      const replay = document.getElementById('replay'); assert.ok(isVisible(replay)); replay.dispatch('click');
      assert.deepEqual(sent, ['replay']);
    }
  }
}

module.exports = { assertKnuffelnResult };
