// Spieleigene Sternhalma-Regeln: Brettgeometrie, Schritte, Sprungketten, Spielerzahlen und Zielabschluss.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { setup, start } = require('../../hilfen/spiele/halma.fixture');
const { plain } = require('../../hilfen/backend');

test('der Stern hat 121 Felder, sechs Lager zu zehn Feldern und eine vollständige Feldkarte im Client', () => {
  const { geometry } = setup(), client = { window: {} };
  assert.equal(geometry.cells().length, 121);
  for (let seat = 0; seat < 6; seat += 1) assert.equal(geometry.camps(seat).length, 10);
  const map = path.resolve(__dirname, '../../../src/client/games/halma/app/halma-well-map.js');
  vm.runInNewContext(fs.readFileSync(map, 'utf8'), client, { filename: 'halma-well-map.js' });
  assert.equal(Object.keys(client.window.HogHalmaWells).length, 121);
  geometry.cells().forEach(cell => assert.ok(client.window.HogHalmaWells[cell.id], cell.id));
});

test('Sternspitzen haben zwei Nachbarn und sind per Schritt und Sprung erreichbar', () => {
  const { geometry, moves } = setup();
  ['4:-8', '8:-4', '4:4', '-4:8', '-8:4', '-4:-4'].forEach(tip => assert.equal(geometry.neighbours(tip).length, 2, tip));
  assert.deepEqual(plain(geometry.neighbours('-4:8')).map(cell => cell.id).sort(), ['-3:7', '-4:7']);
  const mover = { id: 'mover', owner: 'a', position: '-4:7' }, jumper = { id: 'jumper', owner: 'a', position: '-4:6' };
  assert.ok(moves.forPiece([mover], mover).some(route => route.to === '-4:8'));
  assert.ok(moves.forPiece([jumper, { id: 'helper', owner: 'b', position: '-4:7' }], jumper).some(route => route.to === '-4:8'));
});

test('Sprungketten springen über Knuddel ohne zu schlagen und enden nie im Ausgangsfeld', () => {
  const { moves } = setup();
  const pieces = [{ id: 'mover', owner: 'a', position: '0:0' }, { id: 'jump-1', owner: 'b', position: '1:0' }, { id: 'jump-2', owner: 'b', position: '3:0' }];
  const routes = plain(moves.forPiece(pieces, pieces[0]));
  assert.deepEqual(routes.find(route => route.to === '4:0').path, ['2:0', '4:0']);
  assert.ok(routes.every(route => route.to !== '0:0')); assert.equal(pieces.length, 3);
});

test('erlaubt zwei, drei, vier oder sechs Spielende mit unterschiedlichen Farben', () => {
  const { match } = setup();
  assert.match(match.start([{ id: 'one', nick: 'Einzeln' }]).error, /zwei, drei, vier oder sechs/);
  const result = match.start([{ id: 'a', nick: 'Alex', colour: 'red' }, { id: 'b', nick: 'Bea', colour: 'red' }]);
  assert.notEqual(result.game.players[0].colour, result.game.players[1].colour);
  for (const total of [3, 4, 6]) assert.equal(start({ total }).game.pieces.length, total * 10);
});

test('wer alle zehn Knuddel ins gegenüberliegende Lager bringt, gewinnt sofort', () => {
  const { geometry, match, game } = start(), player = game.players[0], target = geometry.camps(geometry.opposite(player.seat));
  const free = target.find(cell => geometry.neighbours(cell).some(next => !target.includes(next.id)));
  const before = geometry.neighbours(free).find(cell => !target.includes(cell.id)).id;
  const own = game.pieces.filter(piece => piece.owner === player.id);
  own.forEach((piece, index) => { piece.position = target.filter(cell => cell !== free)[index] || before; });
  const occupied = new Set(own.map(piece => piece.position));
  const others = geometry.cells().filter(cell => !occupied.has(cell.id) && cell.id !== free);
  game.pieces.filter(piece => piece.owner !== player.id).forEach((piece, index) => { piece.position = others[index].id; });
  assert.equal(match.move(player.id, own[9].id, free).error, undefined);
  assert.deepEqual([game.phase, game.winner], ['finished', player.id]);
  assert.equal(match.snapshot(game, player.id).winner, 'you');
});
