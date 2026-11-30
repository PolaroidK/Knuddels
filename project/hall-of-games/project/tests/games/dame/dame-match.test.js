const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function setup() {
  const root = path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'games', 'dame'), backend = path.resolve(root, '..', '..');
  const context = { HOG: { core: {}, game: {} } };
  ['HogAiLevels.js', 'HogBoardSearch.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(backend, 'core', file), 'utf8'), context, { filename: file }));
  ['DameBoard.js', 'DameSnapshot.js', 'DameMatch.js', 'DameComputer.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(root, 'domain', file), 'utf8'), context, { filename: file }));
  const board = context.HOG.game.createDameBoard();
  return { board, match: context.HOG.game.createDameMatch(board), computer: context.HOG.game.createDameComputer(board) };
}
function start() { const game = setup(), result = game.match.start([{ id: 'a', nick: 'Alex', colour: 'red' }, { id: 'b', nick: 'Bea', colour: 'blue' }]); return { ...game, game: result.game }; }
function clear(board) { for (let index = 0; index < 64; index += 1) board[index] = 0; }

test('baut die klassischen zwölf Steine je Seite auf den dunklen Feldern auf', () => {
  const { board, game } = start();
  assert.equal(board.count(game.board, 1), 12); assert.equal(board.count(game.board, -1), 12);
  assert.equal(game.board[0], -1); assert.equal(game.board[1], 0); assert.equal(game.board[40], 0); assert.equal(game.board[41], 1);
  assert.equal(board.legal(game.board, 1).every((move) => move.capture === null), true);
  assert.equal(board.legal(game.board, 1).length, 7);
});

test('setzt die Schlagpflicht durch und hält die Schlagkette beim selben Stein', () => {
  const { board, match, game } = start(); clear(game.board); game.board[42] = 1; game.board[35] = -1; game.board[21] = -1; game.board[9] = -1;
  assert.deepEqual(board.legal(game.board, 1), [{ from: 42, to: 28, capture: 35 }]);
  const first = match.move('a', 42, 28); assert.equal(first.chain, true); assert.equal(game.forcedFrom, 28); assert.deepEqual(match.snapshot(game, 'a').legal, [{ from: 28, to: 14, capture: 21 }]);
  const second = match.move('a', 28, 14); assert.equal(second.error, undefined); assert.equal(game.board[35], 0); assert.equal(game.board[21], 0); assert.equal(game.turn, 'b');
});

test('krönt einen Stein auf der gegnerischen Grundreihe zur Dame', () => {
  const { match, game } = start(); clear(game.board); game.board[10] = 1; game.board[49] = -1;
  const result = match.move('a', 10, 1); assert.equal(result.error, undefined); assert.equal(game.board[1], 2); assert.equal(game.last.crowned, true);
});

test('Damen dürfen einen Schritt diagonal in beide Richtungen ziehen', () => {
  const { board } = setup(), field = Array(64).fill(0); field[27] = 2;
  const destinations = board.legal(field, 1).map((move) => move.to).sort((left, right) => left - right);
  assert.deepEqual(destinations, [18, 20, 34, 36]);
});

test('der Computer wählt stets einen serverseitig erlaubten Zug und Sichtdaten bleiben klein', () => {
  const { board, match, computer, game } = start(); game.turn = 'b';
  const entry = game.players[1], choice = computer.choose(game, entry, 'Schwer'), result = match.move(entry.id, choice.from, choice.to), view = match.snapshot(game, 'a');
  assert.ok(board.legal(game.board, entry.side).length >= 0); assert.equal(result.error, undefined); assert.ok(JSON.stringify(view).length < 5000);
});

test('liefert Brett-, Nicklisten- und echte Damenfiguren-Assets in der HOG-Palette', () => {
  const root = path.resolve(__dirname, '..', '..', '..', 'src', 'client');
  const html = fs.readFileSync(path.join(root, 'games', 'dame', 'index.html'), 'utf8');
  const style = fs.readFileSync(path.join(root, 'games', 'dame', 'styles', 'dame.css'), 'utf8');
  const overlay = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'games', 'dame', 'ui', 'HogDameOverlay.js'), 'utf8');
  const card = path.join(root, 'assets', 'game-art', 'dame-card.png'), icon = path.join(root, 'assets', 'nicklist', 'dame.png');
  const kings = ['red', 'blue', 'green', 'purple', 'orange', 'pink', 'turquoise', 'yellow'].map((colour) => path.join(root, 'assets', 'figures', 'full', 'knuddel-' + colour + '-king.png'));
  assert.match(html, /channel-theme\.js/); assert.match(html, /hog-victory\.js/); assert.match(style, /navy-gold-chessboard-v1\.png/); assert.match(html, /dame-player-token/); assert.match(overlay, /ClientType\.Android \? 915 : clientType === ClientType\.IOS \? 844 : 820/); assert.equal(require('../../support/backend-views').openConfiguredPopup('games/dame/ui/HogDameOverlay.js', 'createDameOverlay').responsive, true); assert.equal(fs.existsSync(card), true); assert.equal(fs.existsSync(icon), true); assert.equal(kings.every(fs.existsSync), true); assert.match(fs.readFileSync(path.join(root, 'games', 'dame', 'app', 'dame-game.js'), 'utf8'), /king \? '-king' : ''/); assert.deepEqual(fs.readFileSync(icon).subarray(0, 24), Buffer.from([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,64,0,0,0,64]));
});
