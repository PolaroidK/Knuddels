// Spieleigene Knack-Regeln: Wertung, Schieben, Klopfen, Leben und Schwimmen, verdeckte Hände und persönlicher Ausstieg.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start, people, hand } = require('../../hilfen/spiele/knack.fixture');
const { plain } = require('../../hilfen/backend');

test('wertet beste Farbe, Drilling, drei Asse und jede Zehn als zehn', () => {
  const { scoring } = start().match;
  for (const [cards, value] of [
    [[{ suit: 'H', rank: 'A' }, { suit: 'H', rank: 'K' }, { suit: 'D', rank: 'A' }], 21],
    [[{ suit: 'H', rank: '9' }, { suit: 'D', rank: '9' }, { suit: 'S', rank: '9' }], 30.5],
    [[{ suit: 'H', rank: 'A' }, { suit: 'D', rank: 'A' }, { suit: 'S', rank: 'A' }], 31],
    ...['H', 'D', 'S', 'C'].map(suit => [hand(suit, ['A', '10', 'K']), 31]),
  ]) assert.equal(scoring.value(cards), value, JSON.stringify(cards));
  assert.equal(scoring.cardValue({ suit: 'C', rank: '10' }), 10);
});

test('ersetzt die Tischkarten erst, wenn alle hintereinander schieben', () => {
  const { match, game } = start({ random: () => 0 }), old = hand('H', ['7', '8', '9']);
  game.table = old; game.deck = hand('C', ['A', 'K', 'Q']); game.discard = [];
  match.push(1); assert.deepEqual(plain(game.table), plain(old));
  match.push(2); assert.equal(game.table.length, 3); assert.notDeepEqual(plain(game.table), plain(old)); assert.deepEqual(plain(game.discard), plain(old));
});

test('nach dem Klopfen hat jede andere Person genau einen Restzug, erneutes Klopfen ist gesperrt', () => {
  for (const count of [2, 3, 4]) {
    const { match, game } = start({ random: () => 0.4, count });
    match.knock(1); assert.equal(game.knocker, '1');
    if (count > 2) assert.match(match.knock(2).error, /bereits geklopft/);
    for (let index = 2; index <= count; index += 1) { assert.equal(game.turn, String(index)); match.push(index); }
    assert.equal(game.phase, 'round-end', `${count} Personen`); assert.equal(game.result.instant, false);
  }
});

test('der Computer tauscht zu einer erreichbaren 31 und beendet die Runde sofort', () => {
  const { match, computer } = start(), game = match.start([{ id: 7, nick: 'Bot', computer: true }, { id: 8, nick: 'Sam' }]).game;
  game.players[0].hand = hand('H', ['7', '8', '9']); game.table = hand('D', ['A', 'K', 'Q']); game.turn = '7';
  assert.equal(computer.plan(game).type, 'all'); match.swapAll(7);
  assert.equal(game.phase, 'round-end'); assert.equal(game.result.instant, true);
});

test('nach dem dritten Verlust schwimmt man, beim nächsten Verlust scheidet man aus', () => {
  const { match, game } = start({ random: () => 0.3 });
  function loseRound() {
    Object.assign(game, { phase: 'active', turn: '1', knocker: null });
    game.players[0].hand = hand('H', ['A', 'K', 'Q']); game.players[1].hand = hand('C', ['7', '8', '9']); match.knock(1); match.push(2);
  }
  for (const lives of [2, 1, 0]) { loseRound(); assert.equal(game.players[1].lives, lives); match.nextRound(1); }
  assert.equal(game.players[1].swimming, true);
  loseRound(); assert.equal(game.players[1].eliminated, true); assert.deepEqual([game.phase, game.winner], ['finished', '1']);
});

test('fremde Hände bleiben verdeckt, aufgedeckt werden nur Teilnehmende der gewerteten Runde', () => {
  const { match, game } = start({ random: () => 0.4, count: 4 });
  const view = match.snapshot(game, 1);
  assert.equal(view.players[1].hand, undefined); assert.equal(view.players[1].handCount, 3);
  match.swapAll(1); assert.equal(match.snapshot(game, 2).players[0].hand, undefined);
  game.players[3].eliminated = true; game.turn = '2'; match.knock(2); match.push(3); match.push(1);
  const end = match.snapshot(game, 4);
  assert.equal(end.revealed.length, 3); assert.ok(end.revealed.every(entry => entry.id !== '4')); assert.equal(end.legal.swap, false);
});

test('eigene Aufgabe zu dritt beendet nur die persönliche Teilnahme und gibt erst dann frei', () => {
  const { match } = start(), old = match.start([{ id: 11, nick: 'A' }, { id: 12, nick: 'B' }, { id: 13, nick: 'C' }]).game;
  match.resign(11);
  const own = match.snapshot(old, 11), other = match.snapshot(old, 12);
  assert.deepEqual([own.phase, own.personalExit, own.result.kind], ['finished', true, 'resign']);
  assert.equal(other.phase, 'round-end');
  assert.equal(match.releasePlayer(12), false); assert.equal(match.releasePlayer(11), true);
  assert.ok(match.start([{ id: 11, nick: 'A' }, people(4)[3]]).game);
});
