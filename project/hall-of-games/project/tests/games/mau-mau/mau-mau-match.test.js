const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const domain = path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'games', 'mau-mau', 'domain');
function create(random = () => 0) {
  const context = { HOG: { game: {} }, Math: Object.create(Math), Date };
  context.Math.random = random;
  ['MauMauDeck.js', 'MauMauRules.js', 'MauMauGameLifecycle.js', 'MauMauMatch.js', 'MauMauComputer.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(domain, file), 'utf8'), context, { filename: file }));
  const match = context.HOG.game.createMauMauMatch(context.Math.random);
  match.computer = context.HOG.game.createMauMauComputer();
  return match;
}
function people(count) { return Array.from({ length: count }, (_, index) => ({ id: index + 1, nick: 'P' + (index + 1), colour: ['red', 'blue', 'green', 'yellow'][index] })); }
function cards(suit, ranks) { return ranks.map((rank) => ({ id: suit + '-' + rank, suit, rank })); }
function prepare(match, entries = people(2)) { return match.start(entries, { stacking: true }).game; }

test('löst nur ausgeschiedene Personen und bewahrt neue Partien beim späteren Abschluss der alten', () => {
  const match = create(), oldGame = prepare(match, people(3));
  assert.equal(match.releasePlayer(1), false);
  match.resign(1); assert.equal(oldGame.phase, 'active');
  assert.equal(match.releasePlayer(1), true);
  assert.equal(match.getGame(1), null); assert.equal(match.getGame(2), oldGame);
  assert.equal(match.activeGameCount(), 1);
  const newGame = match.start([people(1)[0], { id: 4, nick: 'P4', colour: 'pink' }], {}).game;
  assert.ok(newGame); assert.equal(match.activeGameCount(), 2);
  match.remove(oldGame);
  assert.equal(match.getGame(1), newGame); assert.equal(match.getGame(4), newGame);
  assert.equal(match.activeGameCount(), 1);
});

test('nutzt das vollständige französische Blatt und teilt fünf Karten aus', () => {
  const match = create(), game = prepare(match), deck = match.rules;
  assert.equal(game.players[0].hand.length, 5); assert.equal(game.players[1].hand.length, 5); assert.equal(game.deck.length + game.discard.length + game.players[0].hand.length + game.players[1].hand.length, 52);
  assert.equal(deck.matches({ suit: 'H', rank: 'Q' }, { suit: 'D', rank: 'Q' }, 'D'), true);
});

test('7er sammelt Strafkarten und kann bei aktivem Stapeln gekontert werden', () => {
  const match = create(), game = prepare(match); game.top = { id: 'H-9', suit: 'H', rank: '9' }; game.currentSuit = 'H'; game.discard = [game.top]; game.players[0].hand = cards('H', ['7', 'Q']); game.players[1].hand = cards('C', ['7', 'Q']); game.turn = '1';
  match.play(1, 'H-7'); assert.equal(game.pendingDraw, 2); assert.equal(game.turn, '2'); assert.deepEqual(match.snapshot(game, 2).legal.cards, ['C-7']);
  match.play(2, 'C-7'); assert.equal(game.pendingDraw, 4); assert.equal(game.turn, '1');
});

test('Bube setzt die gewählte Farbe und 8 überspringt eine Person', () => {
  const match = create(), game = prepare(match, people(3)); game.top = { id: 'H-9', suit: 'H', rank: '9' }; game.currentSuit = 'H'; game.discard = [game.top]; game.players[0].hand = [{ id: 'C-J', suit: 'C', rank: 'J' }]; game.turn = '1';
  match.play(1, 'C-J', 'D'); assert.equal(game.currentSuit, 'D'); assert.equal(game.phase, 'finished');
  game.phase = 'active'; game.winner = null; game.players[0].hand = cards('H', ['8', 'Q']); game.top = { id: 'H-7', suit: 'H', rank: '7' }; game.currentSuit = 'H'; game.turn = '1'; match.play(1, 'H-8'); assert.equal(game.turn, '3');
});

test('Mau wird angesagt oder mit zwei Strafkarten gefangen und fremde Hände bleiben privat', () => {
  const match = create(), game = prepare(match); game.top = { id: 'H-9', suit: 'H', rank: '9' }; game.currentSuit = 'H'; game.discard = [game.top]; game.players[0].hand = cards('H', ['9', 'Q']); game.turn = '1';
  match.play(1, 'H-9'); assert.equal(game.players[0].hand.length, 1); match.callMau(1); assert.equal(game.players[0].mauCalled, true); assert.equal(match.snapshot(game, 2).legal.catchMau, false);
  game.players[0].mauCalled = false; game.players[0].mauGrace = 0; game.turn = '2'; match.catchMau(2); assert.equal(game.players[0].hand.length, 3); assert.equal(JSON.stringify(match.snapshot(game, 2)).includes('H-Q'), false);
});

test('Computer spielt eine legale Karte, bevorzugt aber keine fremde Handinformation', () => {
  const match = create(), game = prepare(match, [{ id: 1, nick: 'Bot', computer: true }, { id: 2, nick: 'Sam' }]); game.top = { id: 'H-9', suit: 'H', rank: '9' }; game.currentSuit = 'H'; game.players[0].hand = [{ id: 'C-J', suit: 'C', rank: 'J' }]; game.turn = '1';
  const plan = match.computer.plan(game, match); assert.equal(plan.type, 'play'); assert.equal(plan.cardId, 'C-J'); assert.equal(plan.suit, 'C');
});

test('nach Aufgabe und regulärem Ende bleiben keine spielbaren Aktionen oder aktiven Sitze', () => {
  const match = create(), game = prepare(match); match.resign(2);
  for (const id of [1, 2]) {
    const state = match.snapshot(game, id);
    assert.equal(state.phase, 'finished'); assert.equal(state.legal.draw, false);
    assert.equal(state.legal.mau, false); assert.equal(state.legal.catchMau, false);
    assert.equal(state.legal.resign, false); assert.equal(state.legal.cards.length, 0);
    assert.equal(state.players.some(p => p.active), false);
  }
  match.remove(game); const next = prepare(match);
  next.players[0].hand = cards('H', ['J']); match.play(1, 'H-J', 'H');
  assert.equal(match.snapshot(next, 1).legal.draw, false);
});

test('ausgestiegene Person erhält auch in weiterlaufender Mehrspielerpartie keine Aktionen', () => {
  const match = create(), game = prepare(match, people(3));
  game.players[0].hand = cards('H', ['Q']); match.resign(1);
  const state = match.snapshot(game, 1);
  assert.equal(state.phase, 'active'); assert.equal(state.legal.mau, false);
  assert.equal(state.legal.draw, false); assert.equal(state.legal.cards.length, 0);
  assert.equal(state.players.filter(p => p.active).length, 1);
  assert.ok(match.callMau(1).error);
});

test('Mau-Ansage erlischt beim Nachziehen auf mehr als eine Karte', () => {
  const match = create(), game = prepare(match);
  game.players[0].hand = cards('C', ['2']); game.turn = '1';
  match.callMau(1); assert.equal(game.players[0].mauCalled, true);
  match.draw(1); assert.equal(game.players[0].mauCalled, false);
});

test('bindet Katalog, Cache-Bereich, französische Karten und Spieloberfläche getrennt ein', () => {
  const root = path.resolve(__dirname, '..', '..', '..'); const available = fs.readFileSync(path.join(root, 'src', 'backend', 'core', 'HogAvailableGames.js'), 'utf8'); const manifest = fs.readFileSync(path.join(root, 'config', 'game-packages.js'), 'utf8'); const html = fs.readFileSync(path.join(root, 'src', 'client', 'games', 'mau-mau', 'index.html'), 'utf8'); const client = fs.readFileSync(path.join(root, 'src', 'client', 'games', 'mau-mau', 'app', 'mau-mau-game.js'), 'utf8');
  assert.match(available, /HogMauMauGame/); assert.match(manifest, /'mau-mau': \{ assets: \['assets\/cards\/french\//); assert.match(html, /channel-theme\.js/); assert.match(html, /hog-victory\.js/); assert.match(client, /suit-picker/); assert.match(client, /className = previousTop/);
});
