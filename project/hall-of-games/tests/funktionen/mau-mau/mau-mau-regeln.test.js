// Spieleigene Mau-Mau-Regeln: Blatt, Sonderkarten 7, 8 und Bube, Mau-Ansage und Ausstieg in Mehrspielerpartien.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start, people, cards } = require('../../hilfen/spiele/mau-mau.fixture');
const { plain } = require('../../hilfen/backend');

function top(game, card = { id: 'H-9', suit: 'H', rank: '9' }) { game.top = card; game.currentSuit = card.suit; game.discard = [card]; game.turn = '1'; }

test('teilt aus dem vollständigen 52er-Blatt je fünf Karten aus; Damen passen aufeinander', () => {
  const { match, game } = start();
  assert.deepEqual(game.players.map(player => player.hand.length), [5, 5]);
  assert.equal(game.deck.length + game.discard.length + 10, 52);
  assert.equal(match.rules.matches({ suit: 'H', rank: 'Q' }, { suit: 'D', rank: 'Q' }, 'D'), true);
});

test('eine 7 sammelt Strafkarten und lässt sich beim Stapeln nur mit einer 7 kontern', () => {
  const { match, game } = start(); top(game);
  game.players[0].hand = cards('H', ['7', 'Q']); game.players[1].hand = cards('C', ['7', 'Q']);
  match.play(1, 'H-7'); assert.deepEqual([game.pendingDraw, game.turn], [2, '2']);
  assert.deepEqual(plain(match.snapshot(game, 2).legal.cards), ['C-7']);
  match.play(2, 'C-7'); assert.deepEqual([game.pendingDraw, game.turn], [4, '1']);
});

test('der Bube setzt die gewählte Farbe und eine 8 überspringt die nächste Person', () => {
  const { match, game } = start(undefined, people(3)); top(game);
  game.players[0].hand = cards('C', ['J']); match.play(1, 'C-J', 'D');
  assert.equal(game.currentSuit, 'D'); assert.equal(game.phase, 'finished');
  Object.assign(game, { phase: 'active', winner: null }); top(game, { id: 'H-7', suit: 'H', rank: '7' });
  game.players[0].hand = cards('H', ['8', 'Q']); match.play(1, 'H-8');
  assert.equal(game.turn, '3');
});

test('Mau wird angesagt, erlischt beim Nachziehen und wird ohne Ansage mit zwei Strafkarten gefangen', () => {
  const { match, game } = start(); top(game);
  game.players[0].hand = cards('H', ['9', 'Q']); match.play(1, 'H-9'); match.callMau(1);
  assert.equal(game.players[0].mauCalled, true); assert.equal(match.snapshot(game, 2).legal.catchMau, false);
  Object.assign(game.players[0], { mauCalled: false, mauGrace: 0 }); game.turn = '2'; match.catchMau(2);
  assert.equal(game.players[0].hand.length, 3); assert.equal(JSON.stringify(match.snapshot(game, 2)).includes('H-Q'), false);
  const { match: rules, game: fresh } = start(); fresh.players[0].hand = cards('C', ['2']); fresh.turn = '1';
  rules.callMau(1); assert.equal(fresh.players[0].mauCalled, true);
  rules.draw(1); assert.equal(fresh.players[0].mauCalled, false);
});

test('eine ausgestiegene Person erhält in der weiterlaufenden Mehrspielerpartie keine Aktionen', () => {
  const { match, game } = start(undefined, people(3));
  game.players[0].hand = cards('H', ['Q']); match.resign(1);
  const view = match.snapshot(game, 1);
  assert.equal(view.phase, 'active'); assert.deepEqual([view.legal.mau, view.legal.draw, view.legal.cards.length], [false, false, 0]);
  assert.equal(view.players.filter(player => player.active).length, 1); assert.ok(match.callMau(1).error);
});
