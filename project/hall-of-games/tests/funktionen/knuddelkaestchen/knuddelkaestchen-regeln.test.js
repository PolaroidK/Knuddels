// Spieleigene Knuddelkästchen-Regeln: Kästchengewinn mit Folgezug, Zugwechsel und Partieende.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('../../hilfen/spiele/knuddelkaestchen.fixture');

test('ein geschlossenes Kästchen zählt und gibt einen Folgezug, eine leere Linie wechselt den Zug', () => {
  const { match, game } = start();
  assert.equal(match.move('a', 'h-0-0').claimed, 0); assert.equal(game.turn, 'b');
  assert.match(match.move('b', 'h-0-0').error, /nicht verfügbar/);
  assert.match(match.move('a', 'v-0-0').error, /nicht am Zug/);
  for (const edge of ['v-0-0', 'h-1-0']) game.edges[edge] = 'a';
  const result = match.move('b', 'v-0-1');
  assert.deepEqual([result.claimed, game.boxes['b-0-0'], game.players[1].score, game.turn], [1, 'b', 1, 'b']);
});

test('eine Kante kann zwei Kästchen zugleich schließen', () => {
  const { match, game } = start();
  for (const edge of ['h-0-0', 'v-0-0', 'h-1-0', 'h-0-1', 'h-1-1', 'v-0-2']) assert.equal(match.move(game.turn, edge).error, undefined);
  const player = game.turn, result = match.move(player, 'v-0-1');
  assert.equal(result.claimed, 2); assert.equal(game.turn, player);
  assert.equal(game.players.find(entry => entry.id === player).score, 2);
});

test('das letzte Kästchen beendet die Partie mit dem Punktbesten als Sieger', () => {
  const { match, game } = start();
  match.edgeKeys().forEach(edge => { game.edges[edge] = 'a'; });
  delete game.edges['v-2-3'];
  ['b-0-0', 'b-0-1', 'b-0-2', 'b-1-0', 'b-1-1', 'b-1-2', 'b-2-0', 'b-2-1'].forEach(box => { game.boxes[box] = 'a'; });
  game.players[0].score = 8; game.turn = 'b';
  assert.equal(match.move('b', 'v-2-3').finished, true);
  assert.deepEqual([game.phase, game.winner], ['finished', 'a']);
  assert.ok(match.move('b', 'h-0-0').error);
});
