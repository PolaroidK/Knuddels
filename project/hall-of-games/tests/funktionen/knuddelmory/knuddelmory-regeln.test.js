// Spieleigene Knuddelmory-Regeln: Kartendeck, Pärchen und Fehlversuch, verdeckte Motive und Partieausgänge.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start, pair } = require('../../hilfen/spiele/knuddelmory.fixture');

const other = (game, index) => game.cards.find(card => card.state === 'back' && card.motif !== game.cards[index].motif).index;

function nearlyDone(scores) {
  const state = start(), { game } = state;
  game.cards.forEach(card => { card.state = 'won'; });
  [game.players[0].score, game.players[1].score] = scores;
  game.cards[0].state = 'back'; game.cards[1].state = 'back'; game.cards[1].motif = game.cards[0].motif;
  state.match.flip('a', 0);
  return { ...state, result: state.match.flip('a', 1) };
}

test('mischt aus 64 Motiven jedes Motiv genau zweimal in 8, 16 oder 24 Paaren', () => {
  const { match } = start({ random: () => .19 });
  assert.equal(match.motifs.length, 64);
  for (const [size, cards] of [['small', 16], ['normal', 32], ['large', 48]]) {
    const deck = match.createDeck(size), counts = {};
    deck.forEach(motif => { counts[motif] = (counts[motif] || 0) + 1; });
    assert.equal(deck.length, cards); assert.ok(Object.values(counts).every(count => count === 2));
  }
});

test('ein Pärchen bringt einen weiteren Zug, ein Fehlversuch wechselt erst nach der Auflösung', () => {
  const { match, game } = start(), first = pair(game, game.cards[0].motif);
  match.flip('a', first[0]); assert.equal(match.flip('a', first[1]).game.players[0].score, 1); assert.equal(game.turn, 'a');
  const miss = game.cards.find(card => card.state === 'back').index;
  match.flip('a', miss); assert.equal(match.flip('a', other(game, miss)).resolving, true);
  assert.equal(game.phase, 'resolving'); match.resolve(game); assert.deepEqual([game.phase, game.turn], ['active', 'b']);
});

test('weist fremde Züge, doppeltes Aufdecken und Aktionen während der Auflösung ab', () => {
  const { match, game } = start();
  assert.match(match.flip('b', 0).error, /nicht am Zug/);
  match.flip('a', 0); assert.match(match.flip('a', 0).error, /kann gerade nicht/);
  match.flip('a', other(game, 0)); assert.match(match.flip('a', 3).error, /Keine aktive Partie/);
});

test('die Ansicht verrät keine verdeckten Motive', () => {
  const { match, game } = start({}, 'normal');
  assert.ok(match.snapshot(game, 'a').cards.every(card => card.state !== 'back' || card.motif === null));
});

test('entscheidet Sieg, Unentschieden, zweiten Zeitablauf und Aufgabe', () => {
  const won = nearlyDone([5, 3]); assert.equal(won.result.finished, true); assert.equal(won.game.winner, 'a');
  assert.equal(nearlyDone([3, 4]).game.finishedDraw, true);
  const time = start(); time.match.timeout(time.game); time.game.turn = 'a';
  assert.equal(time.match.timeout(time.game).finished, true); assert.equal(time.game.winner, 'b');
  const surrender = start(); assert.equal(surrender.match.resign('a').finished, true); assert.equal(surrender.game.winner, 'b');
});

test('Aufgabe und endgültiger Zeitablauf drehen offene Karten zurück', () => {
  const open = start(); open.match.flip('a', 0); open.match.resign('a');
  assert.deepEqual([open.game.open.length, open.game.cards[0].state], [0, 'back']);
  const resolving = start(), { game } = resolving, first = pair(game, game.cards[0].motif)[0], second = other(game, first);
  resolving.match.flip('a', first); resolving.match.flip('a', second); resolving.match.resign('a');
  assert.deepEqual([game.open.length, game.cards[first].state, game.cards[second].state], [0, 'back', 'back']);
  const timeout = start(); timeout.match.flip('a', 0);
  Object.assign(timeout.game, { turn: 'a', timeoutStreak: 'a' }); timeout.game.cards[1].state = 'open'; timeout.game.open.push(1);
  assert.equal(timeout.match.timeout(timeout.game).finished, true);
  assert.deepEqual([timeout.game.open.length, timeout.game.cards[1].state], [0, 'back']);
});
