const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function setup() {
  const root = path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'games', 'halma', 'domain'), backend = path.resolve(root, '..', '..', '..');
  const context = { HOG: { core: {}, game: {} } };
  vm.runInNewContext(fs.readFileSync(path.join(backend, 'core', 'HogAiLevels.js'), 'utf8'), context, { filename: 'HogAiLevels.js' });
  ['HalmaGeometry.js', 'HalmaMoves.js', 'HalmaGoalDistance.js', 'HalmaComputer.js', 'HalmaSnapshot.js', 'HalmaMatch.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file }));
  const geometry = context.HOG.game.createHalmaGeometry();
  const moves = context.HOG.game.createHalmaMoves(geometry);
  return { geometry, match: context.HOG.game.createHalmaMatch(geometry, moves, context.HOG.game.createHalmaComputer(geometry)) };
}

test('Sternhalma besitzt 121 Felder und sechs Ziellager mit zehn Feldern', () => {
  const { geometry } = setup();
  assert.equal(geometry.cells().length, 121);
  for (let seat = 0; seat < 6; seat += 1) assert.equal(geometry.camps(seat).length, 10);
});

test('Sternspitzen verbinden sich mit beiden sichtbaren Nachbarfeldern', () => {
  const { geometry } = setup();
  const tips = ['4:-8', '8:-4', '4:4', '-4:8', '-8:4', '-4:-4'];
  tips.forEach((tip) => assert.equal(geometry.neighbours(tip).length, 2));
  assert.deepEqual(geometry.neighbours('-4:8').map((cell) => cell.id).sort(), ['-3:7', '-4:7']);
});

test('Halma erlaubt den Schritt und Sprung in eine Sternspitze', () => {
  const { geometry } = setup();
  const context = { HOG: { game: {} } };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'games', 'halma', 'domain', 'HalmaMoves.js'), 'utf8'), context, { filename: 'HalmaMoves.js' });
  const rules = context.HOG.game.createHalmaMoves(geometry);
  const mover = { id: 'mover', owner: 'a', position: '-4:7' };
  assert.ok(rules.forPiece([mover], mover).some((route) => route.to === '-4:8'));
  const jumper = { id: 'jumper', owner: 'a', position: '-4:6' };
  const jump = rules.forPiece([jumper, { id: 'helper', owner: 'b', position: '-4:7' }], jumper);
  assert.ok(jump.some((route) => route.to === '-4:8'));
});

test('die kalibrierte Feldkarte deckt die korrigierte Geometrie vollständig ab', () => {
  const { geometry } = setup();
  const context = { window: {} };
  const map = path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'halma', 'app', 'halma-well-map.js');
  vm.runInNewContext(fs.readFileSync(map, 'utf8'), context, { filename: 'halma-well-map.js' });
  assert.equal(Object.keys(context.window.HogHalmaWells).length, 121);
  geometry.cells().forEach((cell) => assert.ok(context.window.HogHalmaWells[cell.id], cell.id));
});

test('Halma zieht und springt ohne geschlagene Knuddel', () => {
  const { geometry, match } = setup();
  const game = match.start([{ id: 'a', nick: 'Alex', colour: 'red' }, { id: 'b', nick: 'Bea', colour: 'blue' }]).game;
  const player = game.players[0], move = match.available(game, player)[0], token = game.pieces.find((piece) => piece.id === move.token);
  const result = match.move('a', token.id, move.routes[0].to);
  assert.equal(result.error, undefined); assert.equal(game.pieces.filter((piece) => piece.owner === 'b').length, 10);
  assert.equal(game.last.type, 'move'); assert.ok(game.last.path.length >= 1); assert.ok(geometry.has(token.position));
});

test('findet eine vollständige Sprungkette, ohne übersprungene Knuddel zu entfernen', () => {
  const { geometry } = setup();
  const context = { HOG: { game: {} } };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'games', 'halma', 'domain', 'HalmaMoves.js'), 'utf8'), context, { filename: 'HalmaMoves.js' });
  const rules = context.HOG.game.createHalmaMoves(geometry);
  const pieces = [{ id: 'mover', owner: 'a', position: '0:0' }, { id: 'jump-1', owner: 'b', position: '1:0' }, { id: 'jump-2', owner: 'b', position: '3:0' }];
  const chain = rules.forPiece(pieces, pieces[0]).find((route) => route.to === '4:0');
  assert.deepEqual(chain.path, ['2:0', '4:0']); assert.equal(pieces.length, 3);
});

test('erlaubt nur die vorgesehenen Spielerzahlen und reserviert Farben', () => {
  const { match } = setup();
  assert.match(match.start([{ id: 'one', nick: 'Einzeln' }]).error, /zwei, drei, vier oder sechs/);
  const result = match.start([{ id: 'a', nick: 'Alex', colour: 'red' }, { id: 'b', nick: 'Bea', colour: 'red' }]);
  assert.notEqual(result.game.players[0].colour, result.game.players[1].colour);
});

test('Halma-Paket lädt Theme, Hilfe, Animation und eigene Spielgrafiken', () => {
  const root = path.resolve(__dirname, '..', '..', '..', 'src');
  const html = fs.readFileSync(path.join(root, 'client', 'games', 'halma', 'index.html'), 'utf8');
  const board = fs.readFileSync(path.join(root, 'client', 'games', 'halma', 'app', 'halma-board.js'), 'utf8');
  const style = fs.readFileSync(path.join(root, 'client', 'games', 'halma', 'styles', 'halma-board.css'), 'utf8');
  assert.match(html, /channel-theme\.js/); assert.match(html, /hog-victory\.js/); assert.match(html, /hog-resign-confirmation\.js/);
  assert.match(html, /styles\/halma-board\.css/);
  assert.match(style, /halma-star-board-v1/); assert.match(board, /event\.path/); assert.match(board, /canSelect && !selected/); assert.match(board, /rotate\(4 - row \+ column, -8 \+ row, camp\)/); assert.ok(fs.existsSync(path.join(root, 'client', 'assets', 'game-art', 'halma-card-v1.png')));
});
