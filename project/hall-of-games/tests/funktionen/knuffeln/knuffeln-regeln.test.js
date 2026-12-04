// Spieleigene Knuffeln-Regeln: Kategorien, Oberteil-Bonus, gehaltene Würfel und Zugwechsel.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('../../hilfen/spiele/knuffeln.fixture');
const { plain } = require('../../hilfen/backend');

test('wertet Full House, kleine und große Straße sowie den Knuffel mit festen Punkten', () => {
  const { match, game } = start(2, { values: [0] });
  for (const [dice, category, points] of [[[2, 2, 2, 5, 5], 'full-house', 25], [[1, 2, 3, 4, 6], 'small-straight', 30], [[2, 3, 4, 5, 6], 'large-straight', 40], [[6, 6, 6, 6, 6], 'knuffeln', 50]]) {
    Object.assign(game, { turn: '1', turnIndex: 0, dice, rolls: 1 });
    match.score(1, category);
    assert.equal(game.players[0].card[category], points, category);
  }
});

test('ab 63 Punkten im Oberteil gibt es 35 Bonuspunkte', () => {
  const { match, game } = start();
  Object.assign(game.players[0].card, { ones: 3, twos: 6, threes: 9, fours: 12, fives: 15, sixes: 18 });
  assert.deepEqual(plain(match.snapshot(game, 1).result), { upper: 63, bonus: 35, total: 98 });
});

test('gehaltene Würfel bleiben liegen, nach drei Würfen ist Schluss und nur offene Kategorien zählen', () => {
  const { match, game } = start(2, { values: [0, .2, .4, .6, .8, .99] });
  match.roll(1, []); assert.deepEqual(plain(game.dice), [1, 2, 3, 4, 5]);
  match.roll(1, [0, 2]); assert.deepEqual([game.dice[0], game.dice[2]], [1, 3]);
  match.roll(1, [0]);
  assert.match(match.roll(1, []).error, /dreimal/); assert.match(match.score(1, 'unknown').error, /nicht verfügbar/);
});

test('der Zug wechselt nach der Wertung reihum und alle sehen Würfel, Haltewahl und 13 Kategorien', () => {
  const { match, game } = start(3, { values: [.5] });
  match.roll(1, []); match.roll(1, [0, 2]);
  const own = match.snapshot(game, 1), other = match.snapshot(game, 2);
  assert.deepEqual([own.dice.length, other.dice.length, plain(other.held)], [5, 5, [0, 2]]);
  assert.deepEqual(plain(own.categories).map(category => category.label), ['Einser', 'Zweier', 'Dreier', 'Vierer', 'Fünfer', 'Sechser', 'Dreier Pasch', 'Vierer Pasch', 'Full House', 'Kleine Straße', 'Große Straße', 'Knuffel', 'Chance']);
  match.score(1, 'chance');
  assert.deepEqual([match.snapshot(game, 2).turn, match.snapshot(game, 2).turnId], ['you', '2']);
  assert.match(match.roll(1, []).error, /nicht am Zug/);
});
