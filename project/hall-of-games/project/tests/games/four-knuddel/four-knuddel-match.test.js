const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function createMatch(random) {
  const math = Object.create(Math);
  math.random = random || Math.random;
  const context = { HOG: { core: { random: { next: random || Math.random } }, game: {} }, Math: math };
  const file = path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'games', 'four-knuddel', 'domain', 'FourKnuddelMatch.js');
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), context, { filename: 'FourKnuddelMatch.js' });
  return context.HOG.game.createFourKnuddelMatch(random);
}

function createComputer() {
  const context = { HOG: { core: {}, game: {} } };
  const root = path.resolve(__dirname, '..', '..', '..', 'src', 'backend');
  ['core/HogAiLevels.js', 'core/HogBoardSearch.js', 'games/four-knuddel/domain/FourKnuddelComputer.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file }));
  return context.HOG.game.createFourKnuddelComputer();
}

function joined() { const match = createMatch(); return { match, game: match.start([{ id: 1, nick: 'Alex' }, { id: 2, nick: 'Bea' }]).game }; }

test('startet eine Partie und setzt Knuddel immer auf den niedrigsten freien Platz', () => {
  const { match, game } = joined();
  match.drop(1, 3);
  assert.equal(game.board[5][3], 1);
  match.drop(2, 3);
  assert.equal(game.board[4][3], 2);
});

test('erkennt vier verbundene Knuddel und markiert die Gewinnreihe', () => {
  const { match, game } = joined();
  [0, 1, 2, 3].forEach((column, index) => {
    match.drop(1, column);
    if (index < 3) { match.drop(2, 6); }
  });
  assert.equal(game.phase, 'finished');
  assert.equal(game.winner, '1');
  assert.equal(game.winning.length, 4);
  assert.equal(match.snapshot(game, 1).winner, 'you');
});

test('verweigert einen Zug außerhalb der Reihe und eine volle Spalte', () => {
  const { match, game } = joined();
  assert.match(match.drop(1, 7).error, /Spalte/);
  for (let index = 0; index < 6; index += 1) { const player = game.turn; match.drop(player, 0); }
  assert.match(match.drop(game.turn, 0).error, /voll/);
});

test('findet eine laufende Partie eines Spielers wieder', () => {
  const { match, game } = joined();
  match.drop(1, 2);
  assert.equal(match.getGame(1), game);
  assert.equal(match.getGame(1).board[5][2], 1);
});

test('Computer gewinnt sofort und blockiert eine unmittelbare Gewinnreihe', () => {
  const computer = createComputer();
  const { game } = joined();
  game.players[1].computer = true;
  game.board[5][0] = 2; game.board[5][1] = 2; game.board[5][2] = 2;
  assert.equal(computer.chooseColumn(game, 'easy'), 3);
  game.board[5][0] = 1; game.board[5][1] = 1; game.board[5][2] = 1; game.board[5][3] = 0;
  assert.equal(computer.chooseColumn(game, 'easy'), 3);
});

test('Computerstufe wird mit passendem Nick gespeichert und verändert das Brett nicht', () => {
  const match = createMatch(() => 0.25);
  const result = match.startComputer({ id: 1, nick: 'Alex', colour: 'red' }, { level: 'hard' });
  const game = result.game, computer = createComputer(), before = JSON.stringify(game.board), column = computer.chooseColumn(game, 'hard');
  assert.equal(game.computerLevel, 'hard');
  assert.equal(game.players[0].computer, true);
  assert.equal(game.players[0].nick, 'Mika (KI, schwer)');
  assert.ok(column >= 0 && column < 7);
  assert.equal(JSON.stringify(game.board), before);
});

test('lost den Beginn jeder Computerpartie zufällig aus', () => {
  const computerStarts = createMatch(() => 0.25).startComputer({ id: 1, nick: 'Alex', colour: 'red' }, { level: 'medium', beginner: 'Ich' }).game;
  const playerStarts = createMatch(() => 0.75).startComputer({ id: 2, nick: 'Bea', colour: 'yellow' }, { level: 'medium', beginner: 'Computer' }).game;
  assert.equal(computerStarts.players[0].computer, true);
  assert.equal(playerStarts.players[0].computer, false);
});

test('jede KI-Stufe berechnet echte Zugfolgen und wird mit der Stufe deutlich stärker', () => {
  const computer = createComputer();
  assert.deepEqual(computer.profile('easy'), { depth: 4, timeBudgetMs: 260, memory: 512 });
  assert.deepEqual(computer.profile('medium'), { depth: 6, timeBudgetMs: 700, memory: 4096 });
  assert.deepEqual(computer.profile('hard'), { depth: 10, timeBudgetMs: 1600, memory: 32768 });
});

test('Computer wählt keine volle Spalte', () => {
  const computer = createComputer();
  const { game } = joined();
  game.players[1].computer = true;
  for (let row = 0; row < 6; row += 1) { game.board[row][3] = row % 2 ? 1 : 2; }
  assert.notEqual(computer.chooseColumn(game, 'medium'), 3);
});

test('Schwer verhindert eine gegnerische Doppelbedrohung früh', () => {
  const computer = createComputer();
  const { match, game } = joined();
  game.players[1].computer = true;
  [5, 1, 4, 2, 4, 1, 6, 6, 4].forEach((column) => match.drop(game.turn, column));
  assert.equal(game.turn, '2');
  assert.equal(computer.chooseColumn(game, 'hard'), 3);
});
