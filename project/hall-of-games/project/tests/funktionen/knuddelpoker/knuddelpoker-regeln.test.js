// Spieleigene Knuddelpoker-Regeln: Kombinationen, sieben Runden mit Showdown, Würfelablage und Rundenende nach Aufgabe.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('../../hilfen/spiele/knuddelpoker.fixture');

test('ordnet die klassischen Würfelpoker-Kombinationen und entscheidet Gleichstände über die Beiwürfel', () => {
  const { rules } = start(2, { values: [0] }).match;
  for (const [dice, label] of [[[6, 6, 6, 6, 6], 'Knuddelpoker'], [[4, 4, 4, 4, 2], 'Vierling'], [[2, 2, 2, 5, 5], 'Full House'], [[2, 3, 4, 5, 6], 'Große Straße'], [[5, 5, 2, 2, 6], 'Zwei Paare']]) {
    assert.equal(rules.evaluate(dice).label, label);
  }
  assert.ok(rules.compare(rules.evaluate([6, 6, 3, 2, 1]), rules.evaluate([5, 5, 4, 3, 2])) > 0);
  assert.ok(rules.compare(rules.evaluate([6, 6, 2, 2, 1]), rules.evaluate([5, 5, 4, 4, 6])) > 0);
});

test('sieben Showdowns teilen gleiche Rundenpunkte und beenden die Partie', () => {
  const { match, game } = start(2, { values: [0] });
  for (let round = 1; round <= 7; round += 1) {
    const first = game.turn; match.roll(first, []); match.bank(first);
    const second = game.turn; assert.notEqual(first, second); match.roll(second, []);
    const showdown = match.bank(second);
    assert.deepEqual([game.roundResult.label, game.roundResult.points], ['Knuddelpoker', 8]);
    if (round < 7) assert.equal(match.nextRound(game.turn).error, undefined); else assert.equal(showdown.finished, true);
  }
  assert.equal(game.phase, 'finished'); assert.deepEqual(game.players.map(entry => entry.total), [56, 56]);
});

test('erst nach dem ersten Wurf dürfen Würfel liegen bleiben, höchstens drei Würfe und nur am Zug', () => {
  const { match, game } = start(2, { values: [0, .2, .4, .6, .8] });
  assert.match(match.roll(1, [0]).error, /ersten Wurf/);
  match.roll(1, []); match.roll(1, [0, 2]);
  assert.deepEqual(Array.from(game.players[0].dice), [1, 1, 3, 2, 3]);
  assert.match(match.roll(2, []).error, /nicht am Zug/);
  match.roll(1, [0]); assert.match(match.roll(1, []).error, /drei Würfen/);
});

test('gibt die letzte offene Hand auf, wird die Runde mit den gesicherten Händen ausgewertet', () => {
  const { match, game } = start(4, { values: [.2] });
  for (const id of [1, 2, 3]) { match.roll(id, []); match.bank(id); }
  match.resign(1); assert.equal(match.releasePlayer(1), true);
  match.resign(4);
  assert.deepEqual([game.phase, game.turn], ['round-result', '2']); assert.ok(game.roundResult);
  assert.equal(match.snapshot(game, 4).personalExit, true);
  assert.equal(match.nextRound(2).error, undefined);
});
