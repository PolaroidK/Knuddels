const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const alexCode = ['red', 'orange', 'yellow', 'green'];
const beaCode = ['blue', 'purple', 'green', 'yellow'];

function createMatch(randomSource) {
  const context = { HOG: { core: {}, game: {} }, Math };
  const domain = path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'games', 'knuddelcode', 'domain'), core = path.resolve(domain, '..', '..', '..', 'core');
  vm.runInNewContext(fs.readFileSync(path.join(core, 'HogRandom.js'), 'utf8'), context, { filename: 'HogRandom.js' });
  if (randomSource) { context.HOG.core.random = context.HOG.core.createRandom(randomSource); }
  vm.runInNewContext(fs.readFileSync(path.join(core, 'HogAiLevels.js'), 'utf8'), context, { filename: 'HogAiLevels.js' });
  vm.runInNewContext(fs.readFileSync(path.join(core, 'HogComputerNames.js'), 'utf8'), context, { filename: 'HogComputerNames.js' });
  ['KnuddelcodeRules.js', 'KnuddelcodeComputer.js', 'KnuddelcodeSnapshot.js', 'KnuddelcodeMatch.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(domain, file), 'utf8'), context, { filename: file }));
  return context.HOG.game.createKnuddelcodeMatch();
}

function duel() {
  const match = createMatch();
  const game = match.start([{ id: 1, nick: 'Alex' }, { id: 2, nick: 'Bea' }]).game;
  return { match, game };
}

function activeDuel() {
  const result = duel();
  result.match.setSecret(1, alexCode);
  result.match.setSecret(2, beaCode);
  return result;
}

test('lässt beide Spieler ihren eigenen Geheimcode festlegen', () => {
  const { match, game } = duel();
  assert.equal(match.snapshot(game, 1).canSetSecret, true);
  assert.equal(match.snapshot(game, 2).canSetSecret, true);
  assert.equal(match.snapshot(game, 1).canGuess, false);
  match.setSecret(1, alexCode);
  assert.equal(match.snapshot(game, 2).canSetSecret, true);
  assert.equal(match.snapshot(game, 1).canGuess, false);
  match.setSecret(2, beaCode);
  assert.equal(game.phase, 'active');
  assert.equal(match.snapshot(game, 1).canGuess, true);
  assert.equal(match.snapshot(game, 2).canGuess, true);
});

test('wertet die Rateversuche beider Spieler unabhängig aus', () => {
  const { match, game } = activeDuel();
  match.guess(1, ['blue', 'green', 'purple', 'red']);
  assert.equal(game.rounds['1'].guesses[0].feedback.exact, 1);
  assert.equal(game.rounds['1'].guesses[0].feedback.colors, 2);
  assert.equal(game.rounds['2'].guesses.length, 0);
  assert.equal(match.snapshot(game, 1).opponentAttempts, 0);
  assert.equal(match.snapshot(game, 1).secret, null);
});

test('entscheidet das Duell zugunsten der Lösung mit weniger Versuchen', () => {
  const { match, game } = activeDuel();
  match.guess(1, beaCode);
  assert.equal(match.snapshot(game, 1).waitingForOpponent, true);
  match.guess(2, ['red', 'red', 'red', 'red']);
  match.guess(2, alexCode);
  assert.equal(game.phase, 'finished');
  assert.equal(match.snapshot(game, 1).winner, 'you');
  assert.equal(match.snapshot(game, 2).winner, 'opponent');
  assert.deepEqual(match.snapshot(game, 1).secret, beaCode);
});

test('entscheidet Gleichstand bei gleicher Versuchszahl über die schnellere Lösung', () => {
  const { match, game } = activeDuel();
  match.guess(1, beaCode);
  match.guess(2, alexCode);
  assert.equal(game.phase, 'finished');
  assert.equal(match.snapshot(game, 1).winner, 'you');
});

test('lässt einen ausgeschöpften Spieler warten, während der Gegner weiterrät', () => {
  const { match, game } = activeDuel();
  for (let index = 0; index < 10; index += 1) { match.guess(1, ['red', 'red', 'red', 'red']); }
  assert.equal(match.snapshot(game, 1).waitingForOpponent, true);
  assert.equal(match.snapshot(game, 2).canGuess, true);
  match.guess(2, alexCode);
  assert.equal(match.snapshot(game, 2).winner, 'you');
});

test('lehnt unvollständige Geheimcodes und Rateversuche vor dem Duellstart ab', () => {
  const { match, game } = duel();
  assert.match(match.setSecret(1, ['red']).error, /genau vier/);
  assert.match(match.guess(1, alexCode).error, /gerade keinen/);
  match.setSecret(1, alexCode);
  assert.match(match.guess(1, beaCode).error, /gerade keinen/);
  assert.equal(game.phase, 'setup');
});

test('startet eine Computerpartie mit dem Nutzer als Codeknacker', () => {
  const match = createMatch();
  const game = match.startComputer({ id: 1, nick: 'Alex' }).game;
  const view = match.snapshot(game, 1);
  assert.equal(game.phase, 'active');
  assert.equal(view.computer, true);
  assert.equal(view.canGuess, true);
  assert.match(view.opponent.nick, /^[A-Za-z]+ \(KI\)$/);
});

test('lässt einen Menschen den Computer mit dem Geheimcode schlagen', () => {
  const match = createMatch(), game = match.startComputer({ id: 1, nick: 'Alex' }).game;
  const secret = game.secrets[game.makerId];
  match.guess(1, secret);
  const view = match.snapshot(game, 1);
  assert.equal(view.winner, 'you');
  assert.equal(view.guesses.length, 1);
  assert.deepEqual(view.secret, secret);
});

test('lässt die KI einen menschlichen Geheimcode nur über Hinweise knacken', () => {
  // Der erste Versuch ist sicher kein Soforttreffer; dieser Fall wird separat geprüft.
  const match = createMatch(() => 0);
  const game = match.startComputer({ id: 1, nick: 'Alex' }, { mode: 'KI rät meinen Code', level: 'Mittel' }).game;
  assert.equal(match.snapshot(game, 1).canSetSecret, true);
  assert.equal(match.setSecret(1, alexCode).error, undefined);
  assert.equal(game.phase, 'active');
  assert.equal(match.snapshot(game, 1).canGuess, false);
  assert.equal(match.computerGuess(game).error, undefined);
  assert.equal(game.rounds['computer-1'].guesses.length, 1);
  assert.equal(game.phase, 'active');
  assert.equal(game.rounds['computer-1'].guesses[0].feedback.exact, 1);
  assert.deepEqual(match.snapshot(game, 1).secret, null);
});

test('deckt den Geheimcode bei einem zufälligen KI-Soforttreffer erst mit dem Spielende auf', () => {
  const match = createMatch(() => 0), code = ['red', 'red', 'red', 'red'];
  const game = match.startComputer({ id: 1, nick: 'Alex' }, { mode: 'KI rät meinen Code', level: 'Mittel' }).game;
  match.setSecret(1, code);
  assert.equal(match.snapshot(game, 1).secret, null);
  assert.equal(match.computerGuess(game).error, undefined);
  const view = match.snapshot(game, 1);
  assert.equal(game.phase, 'finished');
  assert.equal(view.winner, 'opponent');
  assert.equal(view.guesses.length, 1);
  assert.equal(view.guesses[0].feedback.exact, 4);
  assert.deepEqual(view.secret, code);
  assert.match(match.computerGuess(game).error, /Kein Computerzug/);
});

test('zeigt KI-Versuche dem Codegeber und deckt den Code am Ende auf', () => {
  const match = createMatch(() => 0), code = alexCode, game = match.startComputer({ id: 1, nick: 'Alex' }, { mode: 'KI rät meinen Code', level: 'Mittel' }).game;
  match.setSecret(1, code);
  match.computerGuess(game);
  assert.equal(match.snapshot(game, 1).guesses.length, 1);
  assert.equal(match.snapshot(game, 1).remainingAttempts, 9);
  assert.deepEqual(match.snapshot(game, 1).secret, null);
  while (game.phase !== 'finished') { match.computerGuess(game); }
  assert.deepEqual(match.snapshot(game, 1).secret, code);
});

test('liefert ausschließlich den eigenen Geheimcode privat zurück und verrät dem Gegner keine Lösung', () => {
  const {match,game}=activeDuel(),alex=match.snapshot(game,1),bea=match.snapshot(game,2);
  assert.deepEqual(alex.ownSecret,alexCode);assert.deepEqual(bea.ownSecret,beaCode);
  assert.equal(alex.secret,null);assert.equal(bea.secret,null);alex.ownSecret[0]='purple';assert.equal(game.secrets['1'][0],'red');
  const solo=createMatch(),ki=solo.startComputer({id:7,nick:'Alex'},{mode:'KI rät meinen Code'}).game;
  solo.setSecret(7,alexCode);assert.deepEqual(solo.snapshot(ki,7).ownSecret,alexCode);
  const bot=ki.players.find(player=>player.computer),botView=solo.snapshot(ki,bot.id);assert.equal(botView.ownSecret,null);assert.equal(botView.secret,null);
  assert.ok(JSON.stringify(solo.snapshot(ki,7)).length<9000);
});
