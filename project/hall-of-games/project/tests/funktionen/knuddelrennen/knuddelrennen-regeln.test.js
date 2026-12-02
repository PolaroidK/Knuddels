// Spieleigene Knuddelrennen-Regeln: elf Bahnen, Bahnwahl, Bewegung nach Würfelsumme, Computerwahl und Ausstieg im Draft.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start, draft } = require('../../hilfen/spiele/knuddelrennen.fixture');

test('elf symmetrische Bahnen sind so lang wie ihre doppelte Würfelwahrscheinlichkeit', () => {
  const { rules } = start();
  assert.deepEqual(Array.from(rules.sums), [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.deepEqual([2, 7, 12].map(sum => [rules.length(sum), rules.chance(sum)]), [[2, 1], [12, 6], [2, 1]]);
  rules.sums.forEach(sum => assert.equal(rules.length(sum) / rules.chance(sum), 2));
});

test('Bahnen werden reihum gewählt und jede genau einmal vergeben', () => {
  const state = start(3), [a, b, c] = state.players;
  assert.equal(state.game.phase, 'draft');
  assert.equal(state.match.chooseLane(a, 7).game.lanes[7], a);
  assert.match(state.match.chooseLane(b, 7).error, /nicht verfügbar/);
  state.match.chooseLane(b, 6); state.match.chooseLane(c, 8);
  assert.equal(state.game.phase, 'roll'); assert.deepEqual(state.game.players.map(entry => entry.lane), [7, 6, 8]);
});

test('nur die Besitzerin der gewürfelten Summe rückt vor und gewinnt am Bahnende', () => {
  const state = start(), [a] = state.players, game = state.game;
  draft(state, [7, 6]); state.match.roll(a, [1, 6]);
  assert.deepEqual(game.players.map(entry => entry.position), [1, 0]);
  game.turnIndex = 0; game.phase = 'roll'; game.players[0].position = state.rules.length(7) - 1;
  state.match.roll(a, [1, 6]);
  assert.equal(game.phase, 'finished'); assert.equal(game.winner, a);
});

test('alle Computerstufen wählen freie Bahnen, die starke bevorzugt die Sieben', () => {
  for (const [level, expected] of [['easy', null], ['medium', null], ['hard', 7]]) {
    const state = start(), [human, bot] = state.game.players;
    state.match.chooseLane(human.id, 2); state.computer.draft(state.match, state.game, bot, level);
    assert.ok(state.rules.length(bot.lane) && bot.lane !== 2, level);
    if (expected) assert.equal(bot.lane, expected);
  }
});

test('ein Ausstieg im Draft wird übersprungen und die erste aktive Person eröffnet das Rennen', () => {
  const state = start(3), [a, b, c] = state.players, game = state.game;
  state.match.chooseLane(a, 7); state.match.resign(b);
  assert.equal(game.phase, 'draft'); assert.equal(game.players[game.turnIndex].id, c);
  state.match.chooseLane(c, 6);
  assert.equal(game.phase, 'roll'); assert.equal(game.players[game.turnIndex].id, a);
  const other = start(3), [, second, third] = other.players;
  other.match.resign(other.players[0]); other.match.chooseLane(second, 7); other.match.chooseLane(third, 6);
  assert.equal(other.game.players[other.game.turnIndex].id, second); assert.ok(!other.match.roll(second, [1, 6]).error);
});
