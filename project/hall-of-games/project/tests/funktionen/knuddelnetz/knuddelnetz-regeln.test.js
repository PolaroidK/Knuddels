// Spieleigene Knuddelnetz-Regeln: Würfel und Kacheln, Anschluss, Wertung, Spezialstücke, Runden und Gleichstand.
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, request, completeRound } = require('../../hilfen/spiele/knuddelnetz.fixture');
const { plain } = require('../../hilfen/backend');

const empty = () => Array(49).fill(null);

test('zwölf Ausgänge, drei Strecken- und ein doppelt belegter Bahnhofwürfel, Drehen und Spiegeln wie die Kacheln', () => {
  const { geometry, tiles } = setup();
  assert.equal(Object.keys(geometry.exits).length, 12);
  assert.deepEqual([geometry.exits['1:0'], geometry.exits['3:0'], geometry.exits['21:3']], ['H', 'R', 'H']);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(value => tiles.face(0, value)), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(value => tiles.face(3, value)), [6, 6, 7, 7, 8, 8]);
  assert.deepEqual([tiles.edges(8, 0, false).join(''), tiles.edges(8, 1, true).join(''), tiles.edges(8, 1, false).join('')], ['HR00', 'RH00', '0HR0']);
});

test('erzwingt Anschluss und Streckenart, erlaubt offene Enden und weist ungültige Felder und Drehungen ab', () => {
  const { placement } = setup(), board = empty();
  assert.ok(placement.check(board, 0, 1, 0, false).valid); assert.match(placement.check(board, 3, 1, 0, false).error, /Ausgang/);
  assert.ok(placement.check(board, 3, 3, 0, false).valid); assert.ok(placement.check(board, 0, 24, 0, false).error);
  board[1] = [0, 0, 0, 1];
  assert.ok(placement.check(board, 0, 8, 0, false).valid); assert.ok(placement.check(board, 3, 8, 0, false).error); assert.ok(placement.check(board, 0, 1, 0, false).error);
  for (const cell of [-1, 49, 1.5, '1', NaN]) assert.ok(placement.check(board, 0, cell, 0, false).error);
  for (const rotation of [-1, 4, 1.5, '1', Infinity]) assert.ok(placement.check(board, 0, 8, rotation, false).error);
});

test('Überführungen trennen Ausgänge, nur der Bahnhof verbindet; ein Netz mit allen Ausgängen zählt 45', () => {
  const f = setup(), board = empty();
  for (let at = 0; at < 7; at++) { board[21 + at] = [0, 1, 0, 1]; board[at * 7 + 3] = [3, 0, 0, 1]; }
  board[24] = [6, 0, 0, 1];
  let score = f.scoring.score(board);
  assert.deepEqual(plain(score.exitGroups).sort(), [2, 2]);
  assert.deepEqual([score.networks, score.highway, score.railway, score.centres, score.errors, score.total], [8, 7, 7, 5, 0, 27]);
  board[24] = [14, 1, 0, 1]; score = f.scoring.score(board);
  assert.deepEqual(plain(score.exitGroups), [4]); assert.deepEqual([score.networks, score.total], [12, 31]);
  const full = Array.from({ length: 49 }, () => [9, 0, 0, 1]);
  for (const [field, rotation] of [[3, 1], [45, 3], [7, 0], [35, 0], [13, 2], [41, 2]]) full[field] = [11, rotation, 0, 1];
  assert.equal(f.networks.inspect(full).networks, 45);
});

test('zählt längste einfache Wege ohne Abzweigungen und Fehler nur für offene Enden im Brett', () => {
  const f = setup(), board = empty();
  board[24] = [9, 0, 0, 1]; for (const field of [17, 31]) board[field] = [0, 0, 0, 1]; for (const field of [23, 25]) board[field] = [0, 1, 0, 1];
  assert.equal(f.longest(board, 'H'), 3);
  board.fill(null); board[0] = [1, 1, 0, 1]; board[1] = [1, 2, 0, 1]; board[7] = [1, 0, 0, 1]; board[8] = [1, 3, 0, 1];
  assert.deepEqual([f.longest(board, 'H'), f.longest(board, 'R')], [4, 0]);
  const open = empty(); open[1] = [0, 0, 0, 1];
  let score = f.scoring.score(open); assert.deepEqual([score.errors, score.highway, score.total], [1, 1, 0]);
  open[8] = [1, 3, 0, 1]; score = f.scoring.score(open); assert.equal(score.errors, 1); assert.deepEqual(plain(score.openEnds), [[8, 3]]);
});

test('weist doppelte Würfelnutzung, fremde Partien und einen vorzeitigen Rundenabschluss ab', () => {
  const f = setup(), p = f.game.players[0], move = f.rules.moves(p, f.game.dice, false)[0], action = request(f.game, p, move);
  assert.ok(!f.match.place(p.id, action).error); assert.ok(f.match.place(p.id, action).error);
  assert.ok(f.match.ready(p.id, request(f.game, p)).error);
  const next = f.rules.moves(p, f.game.dice, false)[0];
  assert.ok(f.match.place(p.id, request(f.game, p, { ...next, source: move.source })).error);
  assert.ok(f.match.place(p.id, { ...request(f.game, p, next), matchId: 'fremd' }).error); assert.ok(f.match.place('fremd', action).error);
});

test('erlaubt ein Spezialstück je Runde, drei insgesamt und jedes nur einmal', () => {
  const f = setup({ solo: true }), p = f.game.players[0], specials = () => f.rules.available(p, f.game.dice).filter(item => item.source.startsWith('s')).length;
  for (let round = 1; round <= 3; round++) {
    const move = f.rules.moves(p, f.game.dice).find(entry => entry.source.startsWith('s'));
    assert.ok(!f.match.place(p.id, request(f.game, p, move)).error); assert.equal(specials(), 0);
    assert.ok(!completeRound(f, p).error); assert.equal(new Set(p.specials).size, round);
  }
  assert.equal(p.specials.length, 3); assert.equal(specials(), 0);
});

test('teilt die Würfel, hält getrennte Bretter und wartet auf beide Personen', () => {
  const f = setup(), [a, b] = f.game.players;
  assert.ok(!completeRound(f, a).error); assert.deepEqual([a.ready, f.game.round, b.board.filter(Boolean).length], [true, 1, 0]);
  assert.ok(!completeRound(f, b).error); assert.deepEqual([f.game.round, a.ready, a.used], [2, false, 0]); assert.notEqual(a.board, b.board);
});

test('bei Punktgleichheit gewinnt die geringere Fehlerzahl', () => {
  const f = setup(), [a, b] = f.game.players; f.game.round = 7; a.used = 15; b.used = 15;
  f.scoring.score = board => ({ total: 20, errors: board === a.board ? 2 : 3 });
  assert.ok(!f.match.ready(a.id, request(f.game, a)).error); assert.ok(!f.match.ready(b.id, request(f.game, b)).error);
  assert.equal(f.game.winner, 'a');
});
