// Spieleigene Knuno-Regeln: Kartenblatt, Strafkarten-Stapeln, Knuddelruf mit Schutzzeit und gesperrtes Ende.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('../../hilfen/spiele/knuno.fixture');
const { plain } = require('../../hilfen/backend');

test('verteilt das vollständige Knuno-Blatt mit 108 Karten', () => {
  const { game } = start();
  assert.equal(game.players[0].hand.length + game.players[1].hand.length + game.deck.length + game.discard.length, 108);
});

test('erlaubt beim Stapeln nur die passende Strafkarte', () => {
  const { match, game } = start(undefined, true), current = game.players[0];
  game.pendingDraw = 2; game.pendingKind = 'draw2';
  current.hand = [{ id: 'red-draw2-x', colour: 'red', value: 'draw2' }, { id: 'wild-wild4-x', colour: 'wild', value: 'wild4' }];
  assert.deepEqual(plain(match.snapshot(game, current.id).legal.cards), ['red-draw2-x']);
});

test('Knuddel ruft nur, wer eine Karte hält, und der Ruf ist für beide sichtbar', () => {
  const { match, game } = start(), [caller, other] = game.players;
  assert.equal(match.call(caller.id).error, 'Du kannst nur mit einer Karte Knuddel rufen.');
  caller.hand = caller.hand.slice(0, 1);
  assert.equal(match.call(caller.id).notice, 'Anna ruft Knuddel!');
  assert.equal(match.snapshot(game, caller.id).player.called, true); assert.equal(match.snapshot(game, other.id).opponent.called, true);
});

test('ein verpasster Knuddelruf bleibt während der Schutzzeit vor dem Fangen geschützt', () => {
  const { match, game } = start(), [current, other] = game.players;
  current.hand = current.hand.slice(0, 1); current.protectedUntil = Date.now() + match.CALL_GRACE_MS;
  assert.equal(match.catchMiss(other.id).error, 'Das geht nur in deinem Zug.');
  game.turn = 1;
  assert.equal(match.catchMiss(other.id).error, 'Es gibt gerade nichts zu fangen.');
});

test('sperrt nach dem Ende Karten, Knuddelruf und Fangen ohne Zustandsänderung', () => {
  const { match, game } = start(undefined, true);
  game.players[0].hand = game.players[0].hand.slice(0, 1); match.resign('b');
  const before = JSON.stringify(game), view = match.snapshot(game, 'a');
  assert.equal(view.legal.cards.length, 0); assert.equal(view.legal.call, false);
  assert.ok(match.call('a').error); assert.ok(match.catchMiss('a').error);
  assert.equal(JSON.stringify(game), before);
});
