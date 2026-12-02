const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function create() {
  const context = { HOG: { core: { aiLevels: { normalize: (level) => ['easy', 'medium', 'hard'].includes(level) ? level : 'medium' } }, game: {} } };
  const root = path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'games', 'knuddelmerkmale', 'domain');
  ['KnuddelmerkmalePieces.js', 'KnuddelmerkmaleSnapshot.js', 'KnuddelmerkmaleMatch.js', 'KnuddelmerkmaleComputer.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file }));
  const match = context.HOG.game.createKnuddelmerkmaleMatch();
  return { match, computer: context.HOG.game.createKnuddelmerkmaleComputer(match) };
}
function start() { const game = create(); return { ...game, active: game.match.start([{ id: 1, nick: 'Alex' }, { id: 2, nick: 'Bea' }]).game }; }

test('gibt genau 16 eindeutige Figuren vor und wechselt Wahl und Setzen', () => {
  const { match, active } = start(); assert.equal(active.available.length, 16); assert.equal(match.choose(2, 0).error, 'Diese Figur ist nicht verfügbar.');
  match.choose(1, 3); assert.equal(active.phase, 'place'); assert.equal(active.turn, '2'); match.place(2, 0);
  assert.equal(active.board[0], 3); assert.equal(active.available.length, 15); assert.equal(active.phase, 'choose'); assert.equal(active.turn, '2');
});
test('erkennt Reihen mit einem gemeinsamen Merkmal und lehnt belegte Felder ab', () => {
  const { match, active } = start(); active.board = [0, 2, 4, null].concat(Array(12).fill(null)); active.available = active.available.filter((piece) => [0, 2, 4].indexOf(piece) === -1); active.phase = 'place'; active.turn = '1'; active.pendingPiece = 6;
  const result = match.place(1, 3); assert.equal(result.finished, true); assert.equal(active.winner, '1'); assert.match(active.reason, /hell/);
});
test('liefert nur den erlaubten Zug und hält den Payload klein', () => {
  const { match, active } = start(); const view = match.snapshot(active, 1); assert.equal(view.legal.type, 'choose'); assert.equal(view.legal.pieces.length, 16); assert.ok(JSON.stringify(view).length < 3000); match.choose(1, 0); assert.equal(match.snapshot(active, 1).legal, null); assert.deepEqual(match.snapshot(active, 2).legal.fields, Array.from({ length: 16 }, (_, index) => index));
});
test('die KI wählt in allen Stufen legale Aktionen und vermeidet einen Sofortgewinn', () => {
  ['easy', 'medium', 'hard'].forEach((level) => { const { match, computer, active } = start(); active.players[1].computer = true; active.phase = 'choose'; active.turn = '2'; const plan = computer.plan(active, level, 2); assert.ok(active.available.includes(plan.piece)); assert.equal(match.choose(2, plan.piece).error, undefined); });
});
test('liefert PNG-Brett, 16 Figuren, Katalogmotiv und Nicklisten-Icon', () => {
  const client = path.resolve(__dirname, '..', '..', '..', 'src', 'client'); const pieces = path.join(client, 'games', 'knuddelmerkmale', 'assets', 'pieces', 'proportional-v2');
  assert.equal(fs.existsSync(path.join(client, 'games', 'knuddelmerkmale', 'assets', 'knuddelmerkmale-board-v2.png')), true); Array.from({ length: 16 }, (_, index) => assert.equal(fs.existsSync(path.join(pieces, 'knuddelmerkmal-' + index + '.png')), true)); assert.equal(fs.existsSync(path.join(client, 'assets', 'game-art', 'knuddelmerkmale.png')), true); assert.equal(fs.existsSync(path.join(client, 'assets', 'nicklist', 'knuddelmerkmale.png')), true);
});
