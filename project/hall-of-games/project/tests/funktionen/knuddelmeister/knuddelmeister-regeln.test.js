// Spieleigene Knuddelmeister-Regeln: Aufstellung, Kartenmuster, Kartentausch, Siegwege, Passen und Anfrageprüfung.
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, request } = require('../../hilfen/spiele/knuddelmeister.fixture');
const { plain } = require('../../hilfen/backend');

function position(seat, hands) {
  const fixture = setup(), { game } = fixture;
  game.board.fill(0); game.turnSeat = seat; game.turn = game.players[seat].id; game.hands[seat] = hands;
  return fixture;
}

test('stellt zwei Meister und acht Schüler auf und verteilt fünf verschiedene von 16 Karten', () => {
  const { cards, game } = setup();
  assert.equal(new Set(cards.list().map(card => card.id)).size, 16);
  assert.deepEqual(plain(game.board.slice(0, 5)), [-1, -1, -2, -1, -1]); assert.deepEqual(plain(game.board.slice(20)), [1, 1, 2, 1, 1]);
  assert.equal(new Set([...game.hands.flat(), game.exchange]).size, 5); assert.equal(game.turnSeat, cards.get(game.exchange).start);
});

test('wendet alle 16 Muster aus beiden Perspektiven an, springt über Figuren und bricht an Kanten nicht um', () => {
  const { cards, rules } = setup();
  for (const card of cards.list()) for (const seat of [0, 1]) {
    const board = Array(25).fill(0); board[12] = seat ? -2 : 2;
    const sign = seat ? -1 : 1, expected = plain(card.steps).map(([x, y]) => 12 + x * sign + y * sign * 5).sort((a, b) => a - b);
    assert.deepEqual(plain(rules.moves({ board, turnSeat: seat, hands: [[card.id], [card.id]], exchange: 'crane' })).map(move => move.to).sort((a, b) => a - b), expected, card.id + ' Seite ' + seat);
  }
  const board = Array(25).fill(0), p = { board, turnSeat: 0, hands: [['tiger'], ['crane']], exchange: 'boar' }; board[22] = 2; board[17] = 1;
  assert.ok(rules.moves(p).some(move => move.from === 22 && move.to === 12));
  board[12] = 1; assert.ok(!rules.moves(p).some(move => move.from === 22 && move.to === 12));
  for (const from of [0, 4, 20, 24]) { board.fill(0); board[from] = 2; p.hands[0] = ['dragon', 'crab']; for (const move of rules.moves(p)) assert.ok(Math.abs(move.to % 5 - from % 5) <= 2); }
});

test('tauscht nur die benutzte Karte gegen die Wechselkarte im selben Platz', () => {
  const { game, rules, match } = setup(), move = rules.moves(game)[0], before = plain(game.hands), old = game.exchange, seat = game.turnSeat;
  assert.equal(match.move(game.turn, request(game, move)).error, undefined);
  const slot = before[seat].indexOf(move.card);
  assert.deepEqual([game.hands[seat][slot], game.hands[seat][1 - slot], game.exchange, game.turnSeat], [old, before[seat][1 - slot], move.card, 1 - seat]);
  assert.deepEqual(plain(game.hands[1 - seat]), before[1 - seat]);
});

test('gewinnt durch Meisterschlag oder Tempeleinzug des Meisters, nicht durch Schüler auf dem Tempel', () => {
  for (const [seat, capture, reason] of [[0, true, /geschlagen/], [0, false, /Tempel/], [1, true, /geschlagen/], [1, false, /Tempel/]]) {
    const { game, match } = position(seat, ['tiger', 'crab']), to = seat ? 22 : 2;
    game.board[12] = seat ? -2 : 2; game.board[capture ? to : seat ? 20 : 4] = seat ? 2 : -2;
    assert.equal(match.move(game.turn, request(game, { card: 'tiger', from: 12, to })).error, undefined);
    assert.deepEqual([game.phase, game.winner], ['finished', game.players[seat].id]); assert.match(game.reason, reason);
  }
  const { game, match } = position(0, ['tiger', 'crab']); game.board[12] = 1; game.board[22] = 2; game.board[4] = -2;
  assert.equal(match.move('a', request(game, { card: 'tiger', from: 12, to: 2 })).error, undefined);
  assert.deepEqual([game.phase, game.winner], ['active', null]);
});

test('erlaubt Passen mit Kartentausch nur bei vollständiger Blockade', () => {
  const { game, match, rules } = position(0, ['crab', 'boar']);
  game.board[0] = 2; for (let field = 1; field < 5; field++) game.board[field] = 1; game.board[24] = -2;
  assert.equal(rules.moves(game).length, 0); assert.equal(rules.actions(game).length, 2);
  const board = plain(game.board), old = game.exchange;
  assert.equal(match.move('a', request(game, { card: 'boar', from: null, to: null })).error, undefined);
  assert.deepEqual(plain(game.board), board); assert.ok(game.hands[0].includes(old)); assert.deepEqual([game.exchange, game.turn], ['boar', 'b']);
  const fresh = setup();
  assert.ok(fresh.match.move(fresh.game.turn, request(fresh.game, { card: fresh.game.hands[fresh.game.turnSeat][0], from: null, to: null })).error);
});

test('weist fremde Karten, ungültige Felder sowie alte oder doppelte Anfragen ab', () => {
  const { game, match, rules } = setup(), action = request(game, rules.moves(game)[0]), turn = game.turn;
  for (const patch of [{ card: game.exchange }, { from: '22' }, { to: 25 }, { ply: -1 }, { matchId: 'fremd' }]) assert.ok(match.move(turn, { ...action, ...patch }).error);
  assert.equal(game.ply, 0);
  assert.equal(match.move(turn, action).error, undefined); assert.ok(match.move(turn, action).error); assert.equal(game.ply, 1);
});
