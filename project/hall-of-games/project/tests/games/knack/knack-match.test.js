const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const domain = path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'games', 'knack', 'domain');
function create(random = () => 0) {
  const context = { HOG: { game: {} }, Math: Object.create(Math) };
  context.Math.random = random;
  ['KnackScoring.js', 'KnackDeck.js', 'KnackSnapshot.js', 'KnackMatch.js', 'KnackComputer.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(domain, file), 'utf8'), context, { filename: file }));
  vm.runInNewContext(fs.readFileSync(path.resolve(domain, '../../../core/HogPlayerMatchIndex.js'), 'utf8'), context);
  const match = context.HOG.game.createKnackMatch(context.Math.random);
  match.computer = context.HOG.game.createKnackComputer(context.Math.random);
  return match;
}
function people(count) { return Array.from({ length: count }, (_, index) => ({ id: index + 1, nick: 'P' + (index + 1), colour: ['red', 'blue', 'green', 'yellow'][index] })); }
function hand(suit, ranks) { return ranks.map((rank) => ({ id: suit + '-' + rank, suit, rank })); }

test('beendet nach eigener Aufgabe nur die persönliche Ansicht und erhält eine neu gestartete Partie', () => {
  const match = create(), old = match.start(people(3)).game;
  match.resign(1);
  const own = match.snapshot(old, 1), other = match.snapshot(old, 2);
  assert.equal(own.phase, 'finished'); assert.equal(own.personalExit, true); assert.equal(own.player.resigned, true);
  assert.equal(own.turnDeadline, null); assert.equal(own.legal.swap, false);
  assert.equal(other.phase, 'round-end'); assert.equal(match.releasePlayer(2), false);
  assert.equal(match.releasePlayer(1), true); assert.equal(match.activeGameCount(), 1);
  const fresh = match.start([people(1)[0], { id: 4, nick: 'P4', colour: 'yellow' }]).game;
  assert.equal(match.activeGameCount(), 2); match.remove(old);
  assert.equal(match.getGame(1), fresh); assert.equal(match.activeGameCount(), 1);
});

test('wertet beste Farbe, Drilling und drei Asse als 31', () => {
  const scoring = create().scoring;
  assert.equal(scoring.value([{ suit: 'H', rank: 'A' }, { suit: 'H', rank: 'K' }, { suit: 'D', rank: 'A' }]), 21);
  assert.equal(scoring.value([{ suit: 'H', rank: '9' }, { suit: 'D', rank: '9' }, { suit: 'S', rank: '9' }]), 30.5);
  assert.equal(scoring.value([{ suit: 'H', rank: 'A' }, { suit: 'D', rank: 'A' }, { suit: 'S', rank: 'A' }]), 31);
});

test('ersetzt die Tischkarten erst wenn alle Personen hintereinander schieben', () => {
  const match = create(() => 0), game = match.start(people(2)).game, old = hand('H', ['7', '8', '9']);
  game.table = old; game.deck = hand('C', ['A', 'K', 'Q']); game.discard = [];
  match.push(1); assert.deepEqual(game.table, old); match.push(2);
  assert.equal(game.table.length, 3); assert.notDeepEqual(game.table, old); assert.deepEqual(game.discard, old);
});

[2, 3, 4].forEach((count) => test('beendet den Klopf-Ablauf mit ' + count + ' Personen nach je einem Restzug', () => {
  const match = create(() => .4), game = match.start(people(count)).game;
  match.knock(1); assert.equal(game.knocker, '1');
  for (let index = 2; index <= count; index += 1) { assert.equal(game.turn, String(index)); match.push(index); }
  assert.equal(game.phase, 'round-end'); assert.equal(game.result.instant, false);
}));

test('reserviert Farben eindeutig und weist Computerspielern freie Farben zu', () => {
  const match = create(() => .2), game = match.start([{ id: 1, nick: 'Alex', colour: 'blue' }, { id: 2, nick: 'Bot', colour: 'blue', computer: true }]).game;
  assert.equal(game.players[0].colour, 'blue'); assert.notEqual(game.players[1].colour, 'blue');
  const lobby = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'games', 'knack', 'ui', 'HogKnackLobby.js'), 'utf8');
  assert.match(lobby, /HOG\.core\.playerColours\.option\('standard', 'red'\)/);
});

test('Computer prüft Tausche und nimmt eine erreichbare 31 vor dem Klopfen', () => {
  const match = create(() => .5), game = match.start([{ id: 1, nick: 'Bot', computer: true }, { id: 2, nick: 'Sam' }]).game;
  game.players[0].hand = hand('H', ['7', '8', '9']); game.table = hand('D', ['A', 'K', 'Q']); game.turn = '1';
  assert.equal(match.computer.plan(game).type, 'all'); match.swapAll(1); assert.equal(game.phase, 'round-end'); assert.equal(game.result.instant, true);
});

test('markiert nach dem dritten Verlust schwimmend und scheidet beim nächsten Verlust aus', () => {
  const match = create(() => .3), game = match.start(people(2)).game;
  function loseRound() {
    game.phase = 'active'; game.turn = '1'; game.knocker = null; game.players[0].hand = hand('H', ['A', 'K', 'Q']); game.players[1].hand = hand('C', ['7', '8', '9']); match.knock(1); match.push(2);
  }
  loseRound(); assert.equal(game.players[1].lives, 2); match.nextRound(1);
  loseRound(); assert.equal(game.players[1].lives, 1); match.nextRound(1);
  loseRound(); assert.equal(game.players[1].lives, 0); assert.equal(game.players[1].swimming, true); match.nextRound(1);
  loseRound(); assert.equal(game.players[1].eliminated, true); assert.equal(game.phase, 'finished'); assert.equal(game.winner, '1');
});

test('hält fremde Hände bis zum Aufdecken privat und verbindet nach Sitzungsabbruch wieder', () => {
  const match = create(() => .1), game = match.start(people(2)).game, view = match.snapshot(game, 1);
  assert.equal(view.players[1].hand, undefined); assert.equal(view.players[1].handCount, 3); assert.equal(JSON.stringify(view).length < 9000, true);
  const events = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'games', 'knack', 'ui', 'HogKnackEvents.js'), 'utf8');
  assert.match(events, /Partie wieder verbunden/); assert.doesNotMatch(events, /onUserLeft:[\s\S]*match\.resign/);
  const html = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knack', 'index.html'), 'utf8');
  const css = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knack', 'styles', 'knack.css'), 'utf8');
  assert.match(html, /channel-theme\.js/); assert.match(html, /hog-victory\.js/); assert.match(css, /grid-template:"header"/); assert.match(css, /overflow-y:visible/);
});

test('behält die erste Kartenauswahl lokal bis die passende Tischkarte gewählt ist', () => {
  const client = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knack', 'app', 'knack-game.js'), 'utf8');
  const html = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knack', 'index.html'), 'utf8');
  const css = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knack', 'styles', 'knack.css'), 'utf8');
  assert.match(client, /localSelection = state === next/);
  assert.match(client, /if \(!localSelection\) \{ selectedHand = null; selectedTable = null; resignArmed = false; \}/);
  assert.match(html, /<section id="players" aria-label="Mitspielende"><\/section>/);
  assert.match(html, /id="resign-cancel"/);
  const view = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knack', 'app', 'knack-view.js'), 'utf8');
  assert.match(view, /player-seat-.*\+ seat/);
  assert.match(client, /resignArmed = true; render\(state\); return/);
  assert.match(view, /Wirklich aufgeben\?/);
  assert.doesNotMatch(client, /window\.confirm/);
  assert.match(css, /#players\.players-3/);
  assert.match(css, /repeat\(4,minmax\(0,1fr\)\)/);
  assert.match(css, /\.table-zone>#players\{display:grid/);
  assert.match(css, /\.hand-zone \.knack-card\{width:clamp\(78px,11vw,96px\)\}/);
  assert.match(client, /HogKnackResults\.render/);
  assert.doesNotMatch(client, /HogVictory\.playForWinner/);
});


test('wertet jede Zehn des 32er-Blatts als zehn statt als grafisch sichtbare Eins', () => {
  const match = create();
  for (const suit of ['H', 'D', 'S', 'C']) {
    assert.equal(match.scoring.cardValue({suit, rank: '10'}), 10);
    assert.equal(match.scoring.value(hand(suit, ['A','10','K'])), 31);
  }
});

test('weist erneutes Klopfen zurück und erhält den letzten Zug', () => {
  const match = create(() => .4), game = match.start(people(3)).game;
  match.knock(1);
  assert.match(match.knock(2).error, /bereits geklopft/);
  assert.equal(game.knocker, '1'); assert.equal(game.remainingKnockTurns, 2);
  match.push(2); match.push(3); assert.equal(game.phase, 'round-end');
});

test('projiziert Aufgabe separat ohne alte Rundenwerte und mit eindeutigem Gesamtsieger', () => {
  const match = create(() => .4), game = match.start(people(2)).game;
  match.knock(1); match.push(2); assert.ok(game.result.values);
  match.resign(1);
  const view = match.snapshot(game, 1);
  assert.equal(view.result.kind, 'resign'); assert.equal(view.result.actor, '1');
  assert.equal(view.winnerId, '2'); assert.equal(view.winner, 'opponent');
  assert.equal(view.revealed.length, 0); assert.equal(view.turnDeadline, null);
  assert.ok(Object.values(view.legal).every(value => value === false));
});

test('deckt nur Teilnehmende der gewerteten Runde auf und sperrt Ausgeschiedene', () => {
  const match = create(() => .4), game = match.start(people(4)).game;
  game.players[3].eliminated = true;
  match.knock(1); match.push(2); match.push(3);
  const view = match.snapshot(game, 4);
  assert.equal(view.revealed.length, 3);
  assert.ok(view.revealed.every(entry => entry.id !== '4'));
  assert.equal(view.legal.swap, false);
  assert.ok(JSON.stringify(view).length < 9000);
});


test('projiziert den tatsächlichen Zug für alle Sitze ohne fremde Karten preiszugeben', () => {
  const match = create(() => .4), game = match.start(people(3)).game;
  match.swapAll(1); const first = match.snapshot(game,2);
  assert.equal(first.action.type,'all'); assert.equal(first.action.actor,'1');
  assert.match(first.action.notice,/tauscht alle drei Karten/);
  assert.equal(first.players[0].hand,undefined);
  match.push(2); const second = match.snapshot(game,1);
  assert.equal(second.action.type,'push'); assert.ok(second.action.serial > first.action.serial);
  assert.equal(second.turnId,'3');
});
