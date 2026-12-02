// Spieleigene Knuddelmühle-Regeln: Brettgeometrie, Setzen, Mühle mit Entfernen und Springen mit drei Knuddeln.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('../../hilfen/spiele/knuddelmuehle.fixture');
const { plain } = require('../../hilfen/backend');

test('das Brett hat 24 Punkte, 16 Mühlen und Knoten mit vier, drei oder zwei Nachbarn', () => {
  const { geometry } = start().match, degrees = geometry.neighbours.map(items => items.length);
  assert.equal(geometry.neighbours.length, 24); assert.equal(geometry.mills.length, 16);
  assert.deepEqual([4, 3, 2].map(degree => degrees.filter(value => value === degree).length), [4, 8, 12]);
});

test('setzt abwechselnd auf freie Punkte und bietet nur der Person am Zug Eingaben an', () => {
  const { match, game } = start();
  assert.match(match.place('b', 0).error, /nicht am Zug/); assert.match(match.place('a', -1).error, /verfügbar/);
  assert.equal(match.place('a', 0).error, undefined); assert.equal(game.turn, 'b'); assert.match(match.place('b', 0).error, /verfügbar/);
  assert.equal(match.snapshot(game, 'a').legal, null);
  assert.deepEqual(plain(match.snapshot(game, 'b').legal), { type: 'place', points: Array.from({ length: 23 }, (_, index) => index + 1) });
});

test('eine Mühle verlangt Entfernen, geschlossene gegnerische Mühlen bleiben geschützt', () => {
  const { match, game } = start();
  game.board[0] = game.board[1] = 1; [8, 9, 10, 14].forEach(point => { game.board[point] = 2; });
  game.players[0].toPlace = 1; game.players[1].toPlace = 0; game.turn = 'a';
  assert.equal(match.place('a', 2).mill, true);
  const legal = match.snapshot(game, 'a').legal;
  assert.equal(legal.type, 'remove'); assert.equal(legal.points.includes(8), false); assert.match(match.capture('a', 8).error, /darfst/);
});

test('mit genau drei Knuddeln darf auf jeden freien Punkt gesprungen werden', () => {
  const { match, game } = start();
  game.players.forEach(entry => { entry.toPlace = 0; });
  game.board[0] = game.board[1] = game.board[2] = 1; [8, 9, 10, 11].forEach(point => { game.board[point] = 2; }); game.turn = 'a';
  const legal = match.snapshot(game, 'a').legal;
  assert.equal(legal.type, 'fly'); assert.ok(legal.moves['0'].includes(23));
});
