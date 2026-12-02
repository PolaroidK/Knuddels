// Spieleigene Knuddelzehn-Regeln: Wertung, Risikotopf mit heißen Würfeln, Fehlwurf, Zielwert und Aufgabe.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { start } = require('../../hilfen/spiele/knuddelzehn.fixture');
const { plain } = require('../../hilfen/backend');

const SCORES = [[[1], 100], [[5], 50], [[1, 1, 1], 1000], [[6, 6, 6], 600], [[2, 2, 2, 2], 400], [[1, 2, 3, 4, 5, 6], 1500], [[2, 2, 3, 3, 4, 4], 750], [[1, 2], 0]];

test('Server und Würfelauswahl im Client werten dieselben Kombinationen nur als vollständige Auswahl', () => {
  const { rules } = start(2, { values: [0] }).match, page = { window: {}, document: {} };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../../src/client/games/knuddelzehn/app/knuddelzehn-interactions.js'), 'utf8'), page);
  const client = page.window.HogKnuddelzehnInteractions;
  for (const [dice, points] of SCORES) {
    assert.equal(rules.score(dice).points, points, `Server ${dice}`); assert.equal(client.points(dice), points, `Client ${dice}`);
  }
  assert.equal(rules.score([1, 2]).valid, false);
  assert.deepEqual(Array.from(client.scoringIndexes([1, 1, 1, 4, 2, 3])), [0, 1, 2]);
});

test('heiße Würfel füllen den Risikotopf, Sichern schreibt ihn gut und gibt den Zug ab', () => {
  const { match, game } = start(2, { values: [0] });
  match.beginRoll(1); assert.deepEqual(Array.from(game.players[0].dice), [1, 1, 1, 1, 1, 1]);
  assert.equal(match.continueRisk(1, [0, 1, 2, 3, 4, 5]).error, undefined);
  assert.deepEqual([game.players[0].pot, game.players[0].diceCount], [8000, 6]);
  match.bank(1, [0]);
  assert.deepEqual([game.players[0].total, game.turn], [8100, '2']);
  assert.match(match.continueRisk(2, [0]).error, /Würfle zuerst/);
});

test('ein Fehlwurf leert den Topf, gibt den Zug ab und bewahrt Werte und Farbe für die Anzeige', () => {
  const { match, game } = start(2, { values: [.2, .4, .6, .9, .2, .4] });
  game.players[0].colour = 'purple';
  match.beginRoll(1);
  assert.deepEqual([game.turn, game.players[0].pot, game.players[0].dice.length], ['2', 0, 0]);
  const { lastRoll } = match.snapshot(game, 1);
  assert.deepEqual(plain(lastRoll.values), [2, 3, 4, 6, 2, 3]); assert.deepEqual([lastRoll.playerId, lastRoll.colour], ['1', 'purple']);
});

test('der Zielwert zählt nur gesichert und beendet die Partie ab 10.000 Punkten', () => {
  for (const initial of [9800, 9900, 9950]) {
    const { match, game } = start(2, { values: [0] });
    game.players[0].total = initial; match.beginRoll(1);
    assert.equal(game.phase, 'active'); match.bank(1, [0]);
    assert.equal(game.phase, initial >= 9900 ? 'finished' : 'active', `Start ${initial}`);
    if (initial >= 9900) { assert.equal(game.ranking[0].nick, 'P1'); assert.equal(match.snapshot(game, 2).winnerId, '1'); }
  }
});

test('Aufgabe schließt auch eine führende Person vom Sieg aus und sperrt ihre Aktionen', () => {
  for (const total of [0, 9900]) {
    const { match, game } = start(2, { values: [0] });
    game.players[0].total = total; match.beginRoll(1); match.resign(1);
    assert.deepEqual([game.winner, game.ranking[0].id], ['2', '2']);
    const view = match.snapshot(game, 1);
    assert.deepEqual([view.winnerId, view.finishReason, view.canRoll], ['2', 'resigned', false]);
    assert.ok(match.beginRoll(1).error && match.continueRisk(1, [0]).error && match.bank(1, [0]).error);
    assert.equal(game.players[0].total, total);
  }
});

test('zu viert entscheidet eine Aufgabe nicht vorzeitig; die nächste aktive Person zieht', () => {
  const { match, game } = start(4, { values: [0] });
  match.resign(2); match.resign(1);
  assert.deepEqual([game.phase, game.turn], ['active', '3']);
  game.players[2].total = 9900; match.beginRoll(3); match.bank(3, [0]);
  assert.equal(game.winner, '3');
});
