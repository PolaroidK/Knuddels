// Spieleigene Knuddelcode-Regeln: geheime Codes, Auswertung, Duellentscheidung und KI-Modus.
const test = require('node:test');
const assert = require('node:assert/strict');
const { alexCode, beaCode, setup, duel, activeDuel } = require('../../hilfen/spiele/knuddelcode.fixture');
const { plain } = require('../../hilfen/backend');

test('beide legen einen vierstelligen Geheimcode fest, erst danach darf geraten werden', () => {
  const { match, game } = duel();
  assert.match(match.setSecret(1, ['red']).error, /genau vier/);
  assert.match(match.guess(1, alexCode).error, /gerade keinen/);
  match.setSecret(1, alexCode);
  assert.deepEqual([match.snapshot(game, 1).canGuess, match.snapshot(game, 2).canSetSecret], [false, true]);
  match.setSecret(2, beaCode);
  assert.equal(game.phase, 'active'); assert.ok(match.snapshot(game, 1).canGuess && match.snapshot(game, 2).canGuess);
});

test('wertet Treffer und Farben je Person unabhängig aus und verrät keine fremde Lösung', () => {
  const { match, game } = activeDuel();
  match.guess(1, ['blue', 'green', 'purple', 'red']);
  const { exact, colors } = game.rounds['1'].guesses[0].feedback;
  assert.deepEqual([exact, colors], [1, 2]);
  assert.equal(game.rounds['2'].guesses.length, 0);
  const alex = match.snapshot(game, 1);
  assert.deepEqual(plain(alex.ownSecret), alexCode); assert.equal(alex.secret, null); assert.equal(alex.opponentAttempts, 0);
  alex.ownSecret[0] = 'purple'; assert.equal(game.secrets['1'][0], 'red');
});

test('das Duell gewinnt, wer mit weniger Versuchen oder bei Gleichstand schneller löst; Ausgeschöpfte warten', () => {
  const fewer = activeDuel();
  fewer.match.guess(1, beaCode); assert.equal(fewer.match.snapshot(fewer.game, 1).waitingForOpponent, true);
  fewer.match.guess(2, ['red', 'red', 'red', 'red']); fewer.match.guess(2, alexCode);
  assert.equal(fewer.match.snapshot(fewer.game, 1).winner, 'you'); assert.deepEqual(plain(fewer.match.snapshot(fewer.game, 1).secret), beaCode);
  const tie = activeDuel(); tie.match.guess(1, beaCode); tie.match.guess(2, alexCode);
  assert.equal(tie.match.snapshot(tie.game, 1).winner, 'you');
  const spent = activeDuel();
  for (let index = 0; index < 10; index += 1) spent.match.guess(1, ['red', 'red', 'red', 'red']);
  assert.equal(spent.match.snapshot(spent.game, 2).canGuess, true); spent.match.guess(2, alexCode);
  assert.equal(spent.match.snapshot(spent.game, 2).winner, 'you');
});

test('gegen den Computer knackt die Person den KI-Code; im Modus „KI rät“ deckt erst das Ende den Code auf', () => {
  const { match } = setup(), game = match.startComputer({ id: 1, nick: 'Alex' }).game;
  assert.match(match.snapshot(game, 1).opponent.nick, /^[A-Za-z]+ \(KI\)$/);
  const secret = game.secrets[game.makerId]; match.guess(1, secret);
  assert.equal(match.snapshot(game, 1).winner, 'you');
  const ki = setup({ random: () => 0 }).match, guessing = ki.startComputer({ id: 2, nick: 'Bea' }, { mode: 'KI rät meinen Code', level: 'Mittel' }).game;
  ki.setSecret(2, ['red', 'red', 'red', 'red']);
  assert.equal(ki.snapshot(guessing, 2).secret, null);
  ki.computerGuess(guessing);
  assert.equal(guessing.phase, 'finished'); assert.equal(ki.snapshot(guessing, 2).winner, 'opponent');
  assert.deepEqual(plain(ki.snapshot(guessing, 2).secret), ['red', 'red', 'red', 'red']);
  assert.match(ki.computerGuess(guessing).error, /Kein Computerzug/);
});
