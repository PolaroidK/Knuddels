// Spieleigene Schachregeln: Zuggenerator (Perft, flach), Sonderzüge, Matt, Remisangebot und Schachuhr.
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, start, play } = require('../../hilfen/spiele/schach.fixture');

test('der Zuggenerator trifft die Perft-Referenzwerte bis Tiefe 2', () => {
  const { chess } = setup();
  const perft = (state, depth) => !depth ? 1 : chess.legalMoves(state).reduce((total, move) => {
    const next = chess.clone(state); chess.applyUnchecked(next, move, false); return total + perft(next, depth - 1);
  }, 0);
  for (const [fen, expected] of [
    [undefined, [20, 400]],
    ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039]],
    ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191]],
  ]) expected.forEach((value, index) => assert.equal(perft(chess.create(fen), index + 1), value, `${fen ?? 'Startstellung'} Tiefe ${index + 1}`));
});

test('setzt en passant, Rochade und Umwandlung regelkonform um', () => {
  const { chess } = setup(), square = name => chess.index(name);
  for (const [fen, move, check] of [
    ['r3k2r/8/8/3pP3/8/8/8/R3K2R w KQkq d6 0 1', { from: square('e5'), to: square('d6') }, state => state.board[square('d5')] === 0],
    ['r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', { from: square('e1'), to: square('g1') }, state => state.board[square('f1')] === chess.PIECES.ROOK],
    ['8/P7/8/8/8/8/8/k6K w - - 0 1', { from: square('a7'), to: square('a8'), promotion: chess.PIECES.QUEEN }, state => state.board[square('a8')] === chess.PIECES.QUEEN],
  ]) {
    const state = chess.create(fen);
    assert.ok(chess.apply(state, move), fen); assert.ok(check(state), fen);
  }
});

test('ein Matt beendet die Partie mit Ergebnis und ohne weitere Züge', () => {
  const state = start(), results = play(state, [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']]);
  assert.ok(results.every(result => !result.error));
  const view = state.match.snapshot(state.game, 'w');
  assert.deepEqual([state.game.phase, view.result, view.check, view.legal.length], ['finished', '0-1', true, 0]);
});

test('ein angenommenes Remisangebot beendet die Partie, ein Zug verwirft das Angebot', () => {
  const state = start();
  state.match.offerDraw('w'); play(state, [['e2', 'e4']]);
  assert.equal(state.game.drawOffer, null);
  state.match.offerDraw('w'); state.match.offerDraw('b');
  assert.deepEqual([state.game.phase, state.match.snapshot(state.game, 'w').result], ['finished', '1/2-1/2']);
});

test('die Schachuhr zählt nur den aktiven Zug und wechselt mit dem Zug', () => {
  const { clock } = setup(), game = { timeMode: '3+0', state: { turn: 'w' } };
  clock.start(game, 0);
  assert.deepEqual([clock.remaining(game, 'w', 1000), clock.remaining(game, 'b', 1000)], [179000, 180000]);
  game.state.turn = 'b'; clock.switchTurn(game, 1000);
  assert.deepEqual([clock.remaining(game, 'w', 1000), clock.remaining(game, 'b', 2000)], [179000, 179000]);
});
