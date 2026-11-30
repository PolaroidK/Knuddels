const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function match(random) {
  const context = { HOG: { game: {} }, Math, Date, Object, String };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../../../src/backend/games/knuno/domain/KnunoMatch.js'), 'utf8'), context);
  return context.HOG.game.createKnunoMatch(random);
}
function start(rules, stacking) { return rules.start([{ id: 'a', nick: 'Anna' }, { id: 'b', nick: 'Ben' }], { stacking }).game; }

test('deals the standard 108-card Knuno deck', () => {
  const rules = match(), game = start(rules, false);
  assert.equal(game.players[0].hand.length + game.players[1].hand.length + game.deck.length + game.discard.length, 108);
});
test('keeps the missed Knuddel call protected for 3.5 seconds', () => {
  const rules = match(), game = start(rules, false), current = game.players[0], other = game.players[1];
  current.hand = current.hand.slice(0, 1); current.protectedUntil = Date.now() + rules.CALL_GRACE_MS;
  assert.equal(rules.catchMiss(other.id).error, 'Das geht nur in deinem Zug.');
  game.turn = 1;
  assert.equal(rules.catchMiss(other.id).error, 'Es gibt gerade nichts zu fangen.');
});
test('shows a successful Knuddel call in both player views', () => {
  const rules = match(), game = start(rules, false), caller = game.players[0], other = game.players[1], result = rules.call(caller.id);
  caller.hand = caller.hand.slice(0, 1);
  const called = rules.call(caller.id), callerView = rules.snapshot(game, caller.id), otherView = rules.snapshot(game, other.id);
  assert.equal(result.error, 'Du kannst nur mit einer Karte Knuddel rufen.');
  assert.equal(called.notice, 'Anna ruft Knuddel!');
  assert.equal(callerView.player.called, true);
  assert.equal(otherView.opponent.called, true);
});
test('allows only the matching penalty card while stacking', () => {
  const rules = match(), game = start(rules, true), current = game.players[0];
  game.pendingDraw = 2; game.pendingKind = 'draw2';
  current.hand = [{ id: 'red-draw2-x', colour: 'red', value: 'draw2' }, { id: 'wild-wild4-x', colour: 'wild', value: 'wild4' }];
  assert.deepEqual(Array.from(rules.snapshot(game, current.id).legal.cards), ['red-draw2-x']);
});

test('sperrt Karten, Knuddelruf und Fangen nach dem Ende ohne Zustandsänderung', () => {
  const rules = match(), game = start(rules, true);
  game.players[0].hand = game.players[0].hand.slice(0, 1);
  rules.resign('b'); const before = JSON.stringify(game);
  const view = rules.snapshot(game, 'a');
  assert.equal(view.legal.cards.length, 0); assert.equal(view.legal.call, false);
  assert.ok(rules.call('a').error); assert.ok(rules.catchMiss('a').error);
  assert.equal(JSON.stringify(game), before);
});

test('spielt vollständige Knuno-Partien mit Sonderkarten und privaten Empfängeransichten', () => {
  for (const stacking of [false, true]) for (const seed of [3, 17, 91]) {
    let randomState = seed, moves = 0;
    const random = () => ((randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0) / 4294967296);
    const rules = match(random), game = start(rules, stacking);
    while (game.phase === 'active' && moves++ < 3000) {
      for (const player of game.players) {
        const view = rules.snapshot(game, player.id);
        assert.equal(view.opponent.cards, undefined);
        assert.ok(JSON.stringify(view).length < 9000);
        assert.ok(JSON.stringify({ ...view, _hogSync: { revision: '1793152800000-999999', recovery: true, force: true } }).length < 9500);
      }
      const current = game.players[game.turn], view = rules.snapshot(game, current.id);
      const result = view.legal.cards.length ? rules.play(current.id, view.legal.cards[Math.floor(random() * view.legal.cards.length)], ['red','blue','green','yellow'][Math.floor(random() * 4)]) : rules.draw(current.id);
      assert.equal(result.error, undefined);
      if (game.phase === 'active' && current.hand.length === 1) rules.call(current.id);
      assert.equal(game.players.reduce((sum, player) => sum + player.hand.length, game.deck.length + game.discard.length), 108);
    }
    assert.equal(game.phase, 'finished', 'Partie endet regulär ohne veränderte Regeln.');
    assert.ok(moves > 7); assert.ok(game.winner);
    for (const player of game.players) assert.equal(rules.snapshot(game, player.id).legal.cards.length, 0);
  }
});

test('keeps computer opponents out of the missing-contact check', () => {
  let now = 0, interval, resigned = 0, game;
  const context = {
    HOG: { game: { createKnunoComputer: () => ({ plan: () => ({ type: 'draw' }) }) }, ui: {}, core: { computerTurns: { thinkDelay: () => 1600 },
      openGameTables() {}, publishSessionState() {},
      expireContacts(contacts, maxAge, active, expired) { Object.keys(contacts).forEach((playerId) => { if (now - contacts[playerId] > maxAge) { expired(playerId, active(playerId)); } }); }
    } },
    Date: { now: () => now }, JSON, String, Object, setTimeout: () => 1, clearTimeout() {}, setInterval(callback) { interval = callback; }
  };
  const match = {
    start(players) { game = { id: 'test', phase: 'active', players, turn: 0 }; return { game, notice: 'Start' }; },
    snapshot: () => ({}), getGame: () => game, activeGameCount: () => 0,
    resign() { resigned += 1; game.phase = 'finished'; return { game, notice: 'Gegner antwortet nicht mehr' }; }, remove() {}
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../../../src/backend/games/knuno/ui/HogKnunoEvents.js'), 'utf8'), context);
  const user = { getUserId: () => 'player', getNick: () => 'Anna' }, events = context.HOG.ui.createKnunoEvents(match, {});
  events.startComputer(user, { timeout: false }, { sendEvent() {} });
  now = 35000; events.onEventReceived(user, 'hog:knuno:ping', {}, null);
  now = 41000; interval();
  assert.equal(resigned, 0);
});
