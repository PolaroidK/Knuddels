const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function create(values) {
  const context = { HOG: { game: {}, core: {} }, Math: Object.create(Math), Date }, backend = path.resolve(__dirname, '..', '..', '..', 'src', 'backend'); let index = 0;
  context.Math.random = () => values[index++ % values.length];
  const root = path.resolve(backend, 'games', 'knuddelzehn', 'domain');
  ['HogPlayerColours.js', 'HogDice.js', 'HogPlayerMatchIndex.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(backend, 'core', file), 'utf8'), context, { filename: file }));
  ['KnuddelzehnRules.js', 'KnuddelzehnSnapshot.js', 'KnuddelzehnMatch.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file }));
  return context.HOG.game.createKnuddelzehnMatch(context.Math.random);
}

test('wertet klassische Zehntausend-Kombinationen nur als vollständige Auswahl', () => {
  const rules = create([0]).rules;
  assert.equal(rules.score([1]).points, 100); assert.equal(rules.score([5]).points, 50);
  assert.equal(rules.score([1, 1, 1]).points, 1000); assert.equal(rules.score([6, 6, 6]).points, 600);
  assert.equal(rules.score([2, 2, 2, 2]).points, 400); assert.equal(rules.score([1, 2, 3, 4, 5, 6]).points, 1500);
  assert.equal(rules.score([2, 2, 3, 3, 4, 4]).points, 750); assert.equal(rules.score([1, 2]).valid, false);
});

test('führt Risikotopf, heiße Würfel, Knuddelzehn und Sicherung serverautoritativ', () => {
  const match = create([0]); const game = match.start([{ id: 1, nick: 'Alex' }, { id: 2, nick: 'Sam' }]).game;
  assert.equal(match.beginRoll(1).error, undefined); assert.deepEqual(Array.from(game.players[0].dice), [1, 1, 1, 1, 1, 1]);
  assert.equal(match.continueRisk(1, [0, 1, 2, 3, 4, 5]).error, undefined); assert.equal(game.players[0].pot, 8000); assert.equal(game.players[0].diceCount, 6); assert.deepEqual(Array.from(match.snapshot(game, 1).securedDice), [1, 1, 1, 1, 1, 1]);
  assert.equal(match.bank(1, [0]).finished, undefined); assert.equal(game.players[0].total, 8100); assert.equal(game.turn, '2');
  assert.match(match.continueRisk(2, [0]).error, /Würfle zuerst/); assert.ok(JSON.stringify(match.snapshot(game, 1)).length < 9000);
  const bust = create([.2, .4, .6, .9, .2, .4]); const bustGame = bust.start([{ id: 3, nick: 'Jo' }, { id: 4, nick: 'Kim' }]).game;
  assert.equal(bust.beginRoll(3).error, undefined); assert.equal(bustGame.turn, '4'); assert.equal(bustGame.players[0].pot, 0); assert.equal(bustGame.players[0].dice.length, 0);
});

test('beendet die Partie beim ersten gesicherten Zielwert', () => {
  const match = create([0]); const game = match.start([{ id: 1, nick: 'Alex' }, { id: 2, nick: 'Sam' }]).game;
  game.players[0].total = 9900; match.beginRoll(1); const result = match.bank(1, [0]);
  assert.equal(result.finished, true); assert.equal(game.phase, 'finished'); assert.equal(game.ranking[0].nick, 'Alex');
});

for (const total of [0, 100, 9900]) {
  test('Aufgabe schließt führende Person mit ' + total + ' Punkten vom Sieg aus', () => {
    const match = create([0]), game = match.start([{ id: 1, nick: 'Alex' }, { id: 2, nick: 'Sam' }]).game;
    game.players[0].total = total;
    match.beginRoll(1); match.resign(1);
    assert.equal(game.winner, '2'); assert.equal(game.ranking[0].id, '2');
    for (const id of [1, 2]) {
      const state = match.snapshot(game, id);
      assert.equal(state.winnerId, '2'); assert.equal(state.finishReason, 'resigned'); assert.equal(state.canRoll, false);
    }
    assert.ok(match.beginRoll(1).error); assert.ok(match.continueRisk(1, [0]).error); assert.ok(match.bank(1, [0]).error);
    assert.equal(game.players[0].total, total);
  });
}

test('Aufgabe bei vier Personen entscheidet nicht vorzeitig und lässt die nächste aktive Person ziehen', () => {
  const match = create([0]), game = match.start([1, 2, 3, 4].map(id => ({ id, nick: 'P' + id }))).game;
  match.resign(2); match.resign(1);
  assert.equal(game.phase, 'active'); assert.equal(game.turn, '3');
  game.players[2].total = 9900; match.beginRoll(3); match.bank(3, [0]);
  assert.equal(game.winner, '3'); assert.equal(game.ranking[0].id, '3');
});

test('Fehlwürfe bewahren Werte und Zugfarbe bis zur sichtbaren Auswertung', () => {
  const match = create([.2, .4, .6, .9, .2, .4]), game = match.start([{ id: 1, nick: 'Alex', colour: 'purple' }, { id: 2, nick: 'Sam', colour: 'green' }]).game;
  match.beginRoll(1); const state = match.snapshot(game, 1);
  assert.equal(state.turnId, '2'); assert.equal(state.lastRoll.playerId, '1'); assert.equal(state.lastRoll.colour, 'purple');
  assert.deepEqual(Array.from(state.lastRoll.values), [2, 3, 4, 6, 2, 3]);
});

test('Zielwert zählt nur gebankt, darunter und bei Überschreitung korrekt', () => {
  for (const initial of [9800, 9900, 9950]) {
    const match = create([0]), game = match.start([{ id: 1, nick: 'Alex' }, { id: 2, nick: 'Sam' }]).game;
    game.players[0].total = initial; match.beginRoll(1);
    assert.equal(game.phase, 'active'); match.bank(1, [0]);
    assert.equal(game.phase, initial >= 9900 ? 'finished' : 'active');
    if (initial >= 9900) { assert.equal(match.snapshot(game, 2).winnerId, '1'); }
  }
});
