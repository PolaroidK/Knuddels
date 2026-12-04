// Spieleigene Domino-Regeln: Steinsatz, Eröffnung, Anlegen, Ziehen und Passen, Wertung und verdeckte Informationen.
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, request, find, situation } = require('../../hilfen/spiele/domino.fixture');
const { plain, seeded } = require('../../hilfen/backend');

test('verteilt die 28 Doppel-Sechser-Steine je nach Personenzahl zu sieben oder fünf', () => {
  for (const count of [2, 3, 4]) {
    const f = setup({ random: seeded(3), count }), ids = f.game.players.flatMap(p => Array.from(p.hand)).concat(Array.from(f.game.stock));
    assert.equal(new Set(ids).size, 28); assert.equal(ids.length, 28);
    assert.ok(f.game.players.every(p => p.hand.length === (count === 2 ? 7 : 5)));
  }
});

test('eröffnet mit dem höchsten Doppelstein, sonst mit der höchsten Augensumme', () => {
  const f = setup();
  for (const [hands, seat] of [[[[0, 0], [5, 6]], 0], [[[4, 4], [6, 6]], 1], [[[0, 6], [3, 4]], 1]]) {
    assert.equal(f.rules.opening(hands.map(([a, b]) => ({ hand: [find(f, a, b)] }))).seat, seat);
  }
});

test('legt an beiden Enden mit passender Hälfte an und kennt keine dritte Abzweigung', () => {
  const f = setup(), id = find(f, 2, 6), chain = [{ left: 6, right: 2 }];
  const moves = plain(f.rules.moves([id], chain, null));
  assert.equal(moves.length, 2); assert.ok(!moves.some(move => move.side === 'top'));
  assert.equal(f.rules.placed(id, 'left', chain, 0, 1).right, 6); assert.equal(f.rules.placed(id, 'right', chain, 0, 2).left, 2);
  assert.equal(f.rules.moves([find(f, 0, 0)], chain, null).length, 0);
});

test('zieht genau einen Stein, erzwingt einen passenden gezogenen Stein und erlaubt sonst nur Passen', () => {
  const f = setup(), g = situation(f, { hands: [[find(f, 0, 0)], [find(f, 1, 1)]], stock: [find(f, 0, 2), find(f, 0, 1)] });
  assert.ok(f.match.act(g, 0, request(g, { type: 'pass' })).error);
  assert.ok(!f.match.act(g, 0, request(g, { type: 'draw' })).error);
  assert.ok(f.match.act(g, 0, request(g, { type: 'draw' })).error);
  assert.ok(!f.match.act(g, 0, request(g, { type: 'pass' })).error); assert.equal(g.current, 1);
  const p = setup(), h = situation(p, { hands: [[find(p, 0, 0)], [find(p, 1, 1)]], stock: [find(p, 0, 6)] });
  p.match.act(h, 0, request(h, { type: 'draw' }));
  assert.ok(p.match.act(h, 0, request(h, { type: 'pass' })).error);
  assert.ok(!p.match.act(h, 0, request(h, { type: 'place', tile: find(p, 0, 6), side: 'left' })).error);
});

test('beendet bei leerer Hand, wertet Blockaden nach Restaugen und gleiche Restaugen als Unentschieden', () => {
  const f = setup(), g = situation(f, { hands: [[find(f, 0, 6)], [find(f, 1, 1)]] });
  f.match.act(g, 0, request(g, { type: 'place', tile: find(f, 0, 6), side: 'left' }));
  assert.deepEqual([g.phase, g.reason, g.winner], ['finished', 'hand', 'human']);
  for (const [mine, expected] of [[[0, 0], [0]], [[0, 2], [0, 1]]]) {
    const b = setup(), blocked = situation(b, { hands: [[find(b, ...mine)], [find(b, 1, 1)]] });
    b.match.act(blocked, 0, request(blocked, { type: 'pass' })); b.match.act(blocked, 1, request(blocked, { type: 'pass' }));
    assert.equal(blocked.reason, 'blocked'); assert.deepEqual(plain(blocked.winners), expected);
  }
  const s = setup(), open = situation(s, { hands: [[find(s, 0, 0)], [find(s, 1, 1)]], stock: [find(s, 0, 1), find(s, 0, 2), find(s, 0, 3), find(s, 0, 4)] });
  for (let seat = 0; seat < 2; seat++) { s.match.act(open, seat, request(open, { type: 'draw' })); s.match.act(open, seat, request(open, { type: 'pass' })); }
  assert.equal(open.phase, 'active', 'Mit Vorrat ist eine volle Passrunde keine Blockade.');
});

test('zeigt weder fremde Hände noch Vorrat und lässt den Computer nur öffentliche Informationen nutzen', () => {
  const f = setup(), g = situation(f, { hands: [[find(f, 0, 0)], [find(f, 1, 1)]], stock: [find(f, 0, 2)], current: 1 });
  f.match.act(g, 1, request(g, { type: 'draw' }));
  const state = f.snapshot(g, 'human');
  assert.ok(!('stock' in state)); assert.ok(state.players.every(p => !('hand' in p) && p.total === null)); assert.ok(!('tile' in state.events.at(-1)));
  const c = setup(), game = c.game; game.current = 1;
  const view = plain(c.computer.view(game)), choice = plain(c.computer.choose(c.computer.view(game), 'hard'));
  game.players[0].hand.reverse(); game.stock.reverse();
  assert.deepEqual(plain(c.computer.view(game)), view); assert.deepEqual(plain(c.computer.choose(c.computer.view(game), 'hard')), choice);
});
