const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parsePage, createElement } = require('../support/client-dom');
const client = path.resolve(__dirname, '../../src/client');
const read = (file) => fs.readFileSync(path.join(client, file), 'utf8');

test('dynamische Pool-Kugeln, Vorschau und Snooker verwenden dieselbe zentrale Assetkennung', () => {
  const preloaded = [], window = { HogAssetUrl: (file) => file + '?v=r-test' };
  const context = { window, HogAssetUrl: window.HogAssetUrl, Image: function () { preloaded.push(this); } };
  vm.runInNewContext(read('app/pool/pool-ball-renderer.js'), context);
  assert.equal(preloaded.length, 16);
  assert.ok(preloaded.every((image) => image.src.endsWith('?v=r-test')));
  assert.equal(window.HogPoolBallRenderer.source(1), '../../assets/pool/balls/pool-ball-1-v4.png?v=r-test');
  window.HogPoolBallAssetPath = () => '../../assets/pool/snooker-balls/snooker-ball-red-v1.png';
  assert.equal(window.HogPoolBallRenderer.source('red-1'), '../../assets/pool/snooker-balls/snooker-ball-red-v1.png?v=r-test');
});

test('Reversi versioniert dynamische Brettfiguren und beide Spielerbilder beim Zustandswechsel', () => {
  const document = parsePage(read('games/reversi/index.html'));
  document.createDocumentFragment = () => createElement('fragment');
  const table = document.querySelector('.reversi-table'); table.clientWidth = 800; table.clientHeight = 800;
  let present;
  const window = { HogAssetUrl: (file) => file + '?v=r-test', addEventListener() {}, getComputedStyle: () => ({ paddingLeft: '0', paddingRight: '0', paddingTop: '0', paddingBottom: '0' }) };
  const context = { window, document, HogAssetUrl: window.HogAssetUrl, HogResignConfirmation: { attach() {} }, HogReversiTransport: { onState(fn) { present = fn; }, onError() {}, connect() {} } };
  vm.runInNewContext(read('games/reversi/app/reversi-game.js'), context);
  const board = Array.from({ length: 8 }, () => Array(8).fill(0)); board[3][3] = 1; board[4][4] = 2;
  present({ phase: 'active', turn: 'you', board, legalMoves: [], player: { nick: 'Mensch', colour: 'blue', score: 2 }, opponent: { nick: 'Computer', colour: 'orange', score: 2 } });
  const images = [document.getElementById('you-figure'), document.getElementById('computer-figure'), ...document.getElementById('board').querySelectorAll('img')];
  assert.equal(images.length, 4);
  assert.ok(images.every((image) => image.src.endsWith('?v=r-test')));
});
