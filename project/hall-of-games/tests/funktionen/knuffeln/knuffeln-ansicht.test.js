// Spieleigene Knuffeln-Ansicht: abgelegte Würfel liegen sortiert neben dem Wurf, nur freie Würfel rollen.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parsePage } = require('../../hilfen/client-dom');

const client = path.resolve(__dirname, '../../../src/client');

function load() {
  const document = parsePage(fs.readFileSync(path.join(client, 'games/knuffeln/index.html'), 'utf8'));
  let receive, rolling;
  const context = { document, Image: function () { this.complete = true; }, addEventListener() {},
    HogKnuffelnTransport: { connect() {}, onState(fn) { receive = fn; }, onError() {}, roll() {}, score() {}, resign() {}, replay() {} },
    HogResignConfirmation: { attach: () => ({ reset() {} }) },
    HogDiceRoll: { show() {}, play(values, render, done) { rolling = values; render([6, 6, 6, 6, 6]); done(); } } };
  context.window = context;
  for (const file of ['app/hog-board-result.js', 'app/game-notice.js', 'games/knuffeln/app/knuffeln-scorecards.js', 'games/knuffeln/app/knuffeln-game.js']) vm.runInNewContext(fs.readFileSync(path.join(client, file), 'utf8'), context);
  context.HogBoardResult.install(document);
  return { byId: id => document.getElementById(id), render: state => receive(state), rolling: () => rolling };
}

function state(rolls, dice, held) {
  const players = [{ id: '1', nick: 'Alex' }, { id: '2', nick: 'Bea' }].map(entry => ({ ...entry, card: { ones: null, chance: null }, result: { upper: 0, bonus: 0, total: 0 } }));
  return { phase: 'active', turn: 'you', turnId: '1', turnNick: 'Alex', rolls, dice, held, notice: '', player: players[0], players, ranking: [],
    categories: [{ id: 'ones', label: 'Einser', group: 'Oben' }, { id: 'chance', label: 'Chance', group: 'Unten' }], candidates: { ones: 3, chance: 18 } };
}

const labels = view => view.byId('held-dice').children.map(die => die.getAttribute('aria-label'));

test('beim Nachwurf rollen nur freie Würfel; abgelegte liegen aufsteigend sortiert daneben', () => {
  const view = load();
  view.render(state(1, [2, 3, 4, 5, 6], []));
  view.byId('dice').children[0].dispatch('click');
  view.render(state(2, [2, 1, 1, 1, 1], [0]));
  assert.deepEqual(view.rolling(), [2, 1, 1, 1, 1]);
  assert.deepEqual(labels(view), ['2 Augen, behalten']);
  assert.equal(view.byId('dice').children.length, 4);
  assert.ok(view.byId('dice').children.every(die => die.className === 'die rolling'));
  const sorted = load(); sorted.render(state(1, [6, 2, 5, 3, 4], [0, 1, 2, 3, 4]));
  assert.deepEqual(labels(sorted), [2, 3, 4, 5, 6].map(value => value + ' Augen, behalten'));
});
