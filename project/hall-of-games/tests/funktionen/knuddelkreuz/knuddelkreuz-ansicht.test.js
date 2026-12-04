// Spieleigene Knuddelkreuz-Ansicht: Die Trefferflächen liegen auf den Zahlenzentren beider Wertungsblattgrafiken.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parsePage } = require('../../hilfen/client-dom');
const { start } = require('../../hilfen/spiele/knuddelkreuz.fixture');

const client = path.resolve(__dirname, '../../../src/client'), folder = path.join(client, 'games/knuddelkreuz');
const settle = async () => { for (let index = 0; index < 20; index++) await Promise.resolve(); };

test('alle 44 Trefferflächen übernehmen die Zahlenzentren der breiten und der mobilen Druckgrafik', async () => {
  const state = start(), document = parsePage(fs.readFileSync(path.join(folder, 'index.html'), 'utf8'));
  const resign = document.getElementById('resign'); resign.insertAdjacentElement = (where, node) => resign.parentNode.appendChild(node);
  let receive;
  const context = { document, Promise, Date, setInterval: () => 1, setTimeout: () => 1, clearTimeout() {}, addEventListener() {},
    HogVictoryFireworks: { play() {} }, HogDiceRoll: { show() {}, play(values, render) { render(values, true); } },
    HogCrossTransport: { connect() {}, onState(fn) { receive = fn; }, onError() {} } };
  context.window = context;
  const files = ['app/game-notice', 'app/hog-board-result', 'app/hog-resign-confirmation', 'app/hog-victory',
    ...['dice', 'results', 'sheet', 'game'].map(name => 'games/knuddelkreuz/app/knuddelkreuz-' + name)];
  for (const name of files) vm.runInNewContext(fs.readFileSync(path.join(client, name + '.js'), 'utf8'), context);
  context.HogBoardResult.install(document);
  receive(JSON.parse(JSON.stringify(state.snapshot(state.game, '1')))); await settle();
  const rows = document.getElementById('rows').children;
  for (const variant of ['wide', 'mobile']) {
    const svg = fs.readFileSync(path.join(folder, `assets/knuddelkreuz-scorecard-${variant}-v2.svg`), 'utf8');
    const centres = [...svg.matchAll(/<circle cx="(\d+)" cy="(\d+)" r="28"/g)].slice(0, 44);
    assert.equal(centres.length, 44);
    rows.forEach((row, rowIndex) => row.querySelectorAll('button').forEach((button, column) =>
      assert.equal(parseFloat(button.style.left) * 16, Number(centres[rowIndex * 11 + column][1]), `${variant} Reihe ${rowIndex} Spalte ${column}`)));
  }
});
