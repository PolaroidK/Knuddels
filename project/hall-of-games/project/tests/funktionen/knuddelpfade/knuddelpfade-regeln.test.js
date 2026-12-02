// Spieleigene Knuddelpfade-Regeln: Startränder, Kachelsatz mit Drehungen, Legen, Ausscheiden am Rand und private Hände.
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, start } = require('../../hilfen/spiele/knuddelpfade.fixture');

test('setzt bis zu vier Knuddel an unterschiedliche Brettränder und teilt je drei Kacheln aus', () => {
  const { game } = start(undefined, [1, 2, 3, 4].map(id => ({ id, nick: 'P' + id })));
  assert.equal(game.players.length, 4);
  assert.deepEqual(game.players.slice(0, 2).map(player => player.x + ':' + player.y), ['0:5', '5:0']);
  assert.equal(game.players[0].hand.length, 3);
});

test('der 35er-Kachelsatz hat keine Drehdoppelungen, wird ohne Doppelung ausgeteilt und dreht Ausgänge mit', () => {
  const { tiles, game } = start(), dealt = game.players.flatMap(player => player.hand);
  assert.equal(tiles.templates().length, 35); assert.equal(new Set(dealt).size, dealt.length); assert.equal(game.deck.length, 29);
  for (const template of tiles.templates()) for (let rotation = 0; rotation < 4; rotation++) {
    tiles.connections(template).forEach((exit, entry) => assert.equal(tiles.exit({ template, rotation }, (entry + rotation * 2) % 8), (exit + rotation * 2) % 8));
  }
  const lagen = template => new Set([0, 1, 2, 3].map(rotation => Array.from({ length: 8 }, (_, entry) => tiles.exit({ template, rotation }, entry)).join())).size;
  assert.deepEqual(['tile-01', 'tile-10', 'tile-02'].map(lagen), [1, 2, 4]);
});

test('legt eine gedrehte Kachel serverseitig, zieht nach und meldet den Weg mit Ein- und Ausgang', () => {
  const { match, game } = start(); game.players[0].hand = ['tile-01'];
  assert.equal(match.place(1, 0, 1).error, undefined);
  assert.equal(game.board['0:5'].rotation, 1); assert.equal(game.players[0].hand.length, 1);
  const { lastMove } = match.snapshot(game, 1);
  assert.ok(lastMove.trace.length); assert.equal(typeof lastMove.trace[0].entry, 'number'); assert.equal(typeof lastMove.trace[0].exit, 'number');
});

test('ein Knuddel am offenen Rand scheidet aus und der letzte verbliebene gewinnt', () => {
  const { tiles, match, game } = start(), [player] = game.players;
  Object.assign(player, { x: 0, y: 0, entry: 5 });
  player.hand = [tiles.templates().find(template => { const exit = tiles.exit({ template, rotation: 0 }, 5); return exit < 2 || exit > 5; })];
  match.place(1, 0, 0);
  assert.deepEqual([player.alive, game.phase, game.winner], [false, 'finished', '2']);
});

test('die Ansicht zeigt nur die eigene Hand mit vollständigen Kachelverbindungen', () => {
  const { match, game } = start(), view = match.snapshot(game, 1);
  assert.equal(view.hand.length, 3); assert.equal(view.players[1].hand, undefined);
  assert.equal(view.hand[0].connections.length, 8); assert.match(view.hand[0].template, /^tile-\d{2}$/);
});
