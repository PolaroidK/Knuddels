const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function create(values) {
  const context = { HOG: { game: {}, core: {} }, Math: Object.create(Math), Date }, backend = path.resolve(__dirname, '..', '..', '..', 'src', 'backend'); let index = 0;
  context.Math.random = () => values[index++ % values.length];
  const root = path.resolve(backend, 'games', 'knuddelpoker', 'domain');
  ['HogPlayerColours.js', 'HogDice.js', 'HogPlayerMatchIndex.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(backend, 'core', file), 'utf8'), context, { filename: file }));
  ['KnuddelpokerRules.js', 'KnuddelpokerMatch.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file }));
  return context.HOG.game.createKnuddelpokerMatch(context.Math.random);
}

test('ordnet klassische Würfelpoker-Kombinationen und Tie-Breaker korrekt', () => {
  const match = create([0]); const rules = match.rules;
  assert.equal(rules.evaluate([6, 6, 6, 6, 6]).label, 'Knuddelpoker');
  assert.equal(rules.evaluate([4, 4, 4, 4, 2]).label, 'Vierling');
  assert.equal(rules.evaluate([2, 2, 2, 5, 5]).label, 'Full House');
  assert.equal(rules.evaluate([2, 3, 4, 5, 6]).label, 'Große Straße');
  assert.equal(rules.evaluate([5, 5, 2, 2, 6]).label, 'Zwei Paare');
  assert.ok(rules.compare(rules.evaluate([6, 6, 3, 2, 1]), rules.evaluate([5, 5, 4, 3, 2])) > 0);
  assert.ok(rules.compare(rules.evaluate([6, 6, 2, 2, 1]), rules.evaluate([5, 5, 4, 4, 6])) > 0);
});

test('wertet sieben Showdowns, geteilte Rundenpunkte und den Abschluss serverautoritativ', () => {
  const match = create([0]); const started = match.start([{ id: 1, nick: 'Alex' }, { id: 2, nick: 'Sam' }]); const game = started.game;
  for (let round = 1; round <= 7; round += 1) {
    const first = game.turn; assert.equal(match.roll(first, []).error, undefined); assert.equal(match.bank(first).error, undefined);
    const second = game.turn; assert.notEqual(first, second); const result = match.roll(second, []); assert.equal(result.error, undefined); const showdown = match.bank(second);
    assert.equal(game.roundResult.label, 'Knuddelpoker'); assert.equal(game.roundResult.points, 8);
    if (round < 7) { assert.equal(showdown.finished, undefined); assert.equal(match.nextRound(game.turn).error, undefined); }
    else { assert.equal(showdown.finished, true); }
  }
  assert.equal(game.phase, 'finished'); assert.equal(game.players[0].total, 56); assert.equal(game.players[1].total, 56);
  const snapshot = match.snapshot(game, 1); assert.equal(snapshot.ranking.length, 2); assert.ok(JSON.stringify(snapshot).length < 9000);
});

test('schützt Würfelablage und Zugfolge', () => {
  const match = create([0, .2, .4, .6, .8]); const game = match.start([{ id: 1, nick: 'Alex' }, { id: 2, nick: 'Sam' }]).game;
  assert.match(match.roll(1, [0]).error, /ersten Wurf/); match.roll(1, []); match.roll(1, [0, 2]);
  assert.deepEqual(Array.from(game.players[0].dice), [1, 1, 3, 2, 3]); assert.equal(game.players[0].dice[0], 1); assert.equal(game.players[0].dice[2], 3); assert.match(match.roll(2, []).error, /nicht am Zug/);
  match.roll(1, [0]); assert.match(match.roll(1, []).error, /drei Würfen/);
});

test('wertet die Runde aus, wenn nach gesicherten Händen die letzte aktive Hand aufgibt', () => {
  const match = create([.2]), game = match.start([1, 2, 3, 4].map(id => ({ id, nick: 'P' + id }))).game;
  for (const id of [1, 2, 3]) { match.roll(id, []); match.bank(id); }
  match.resign(1); assert.equal(match.releasePlayer(1), true);
  match.resign(4);
  assert.equal(game.phase, 'round-result'); assert.equal(game.turn, '2');
  assert.ok(game.roundResult); assert.equal(match.snapshot(game, 4).personalExit, true);
  assert.equal(match.nextRound(2).error, undefined);
});
