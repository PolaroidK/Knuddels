const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function createMatch() {
  const context = { HOG: { core: {}, game: {} } }, root = path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'games', 'reversi', 'domain'), backend = path.resolve(root, '..', '..', '..');
  ['HogAiLevels.js', 'HogBoardSearch.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(backend, 'core', file), 'utf8'), context, { filename: file }));
  ['ReversiBoard.js', 'ReversiColours.js', 'ReversiComputer.js', 'ReversiMatch.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file }));
  const board = context.HOG.game.createReversiBoard();
  const computer = context.HOG.game.createReversiComputer(board);
  return { board, computer, match: context.HOG.game.createReversiMatch(board, computer, context.HOG.game.createReversiColours()) };
}

test('Knuddelversi beginnt mit vier Figuren und vier möglichen blauen Zügen', () => {
  const { board, match } = createMatch(), result = match.start({ id: 1, nick: 'Alex' }), state = match.snapshot(result.game);
  assert.equal(board.score(result.game.board, 1), 2); assert.equal(board.score(result.game.board, 2), 2);
  assert.equal(state.legalMoves.length, 4); assert.equal(state.turn, 'you');
});

test('behält die gewählte Spielerfarbe für Punktestand und Spielhinweis bei', () => {
  const { match } = createMatch(), result = match.start({ id: 1, nick: 'Alex', colour: 'orange' }), state = match.snapshot(result.game);
  assert.equal(state.player.colour, 'orange'); assert.equal(state.opponent.colour, 'blue');
  assert.equal(state.player.score, 2); assert.equal(state.opponent.score, 2); assert.match(result.notice, /Orange/);
});

test('zeichnet Brettfiguren mit den Farben aus dem Spiel-Snapshot', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'reversi', 'app', 'reversi-game.js'), 'utf8');
  assert.match(source, /updateFigure\(tile, occupied \? \(value === 1 \? state\.player\.colour : state\.opponent\.colour\) : null, motion, delay\)/);
});

test('behält das Knuddelversi-Brett bei Spielstand-Updates im DOM', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'reversi', 'app', 'reversi-game.js'), 'utf8');
  assert.match(source, /var state = null, board = document\.getElementById\('board'\), table = document\.querySelector\('\.reversi-table'\), squares = \[\], previous = null, queue = \[\], animationBusy = false/);
  assert.match(source, /function renderBoard\(moves\)/); assert.match(source, /if \(!squares\.length\)/);
  assert.match(source, /updateSquare\(tile, row, column, moves\)/); assert.match(source, /if \(animationBusy\) \{ queue\.push\(next\); return; \}/);
  assert.doesNotMatch(source, /board\.textContent = ''/);
});

test('dreht beim regelkonformen Zug eingeschlossene gegnerische Knuddel um', () => {
  const { match } = createMatch(), game = match.start({ id: 1, nick: 'Alex' }).game, result = match.move(1, 2, 3);
  assert.equal(game.board[2][3], 1); assert.equal(game.board[3][3], 1); assert.equal(result.game.turn, 2);
});

test('liefert den eindeutigen Gewinner und Aufgabegrund im Abschluss-Snapshot', () => {
  const { match } = createMatch(), game = match.start({ id: 1, nick: 'Alex' }).game;
  match.resign(1);
  const state = match.snapshot(game);
  assert.equal(state.phase, 'finished'); assert.equal(state.winner, 'opponent'); assert.equal(state.endReason, 'resigned');
  assert.deepEqual(state.legalMoves, []);
});

test('verweigert Züge auf nicht erlaubte Felder', () => {
  const { match } = createMatch();
  match.start({ id: 1, nick: 'Alex' });
  assert.match(match.move(1, 0, 0).error, /keinen Knuddel/);
  assert.match(match.move(1, 3, 3).error, /keinen Knuddel/);
});

test('Computer bevorzugt eine freie Ecke', () => {
  const { board, computer } = createMatch();
  const field = board.create();
  field[0][1] = 1; field[0][2] = 2;
  assert.deepEqual(computer.choose(field, 2), { row: 0, column: 0, flips: 1 });
});

test('zeigt Aufgabe auf dem Brett und entfernt die Partie erst bei Lobbywahl', () => {
  const context = { HOG: { core: {}, ui: {} }, JSON, String, setTimeout, clearTimeout }, root = path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'games', 'reversi'); let game = { id: 'g1', player: { id: '1' }, phase: 'active' }, removed = 0, returned = 0, announced = 0, sent = [];
  vm.runInNewContext(fs.readFileSync(path.resolve(root, '../../core/HogSessionPublisher.js'), 'utf8'), context, { filename: 'HogSessionPublisher.js' });
  vm.runInNewContext(fs.readFileSync(path.join(root, 'ui', 'HogReversiEvents.js'), 'utf8'), context, { filename: 'HogReversiEvents.js' });
  const session = { sendEvent: (type, data) => sent.push({ type, data }) }, events = context.HOG.ui.createReversiEvents({ start: () => ({ game, notice: 'Start' }), getGame: () => game, snapshot: (value, notice) => ({ phase: value.phase, endReason: value.endReason, notice }), resign: () => { game.phase = 'finished'; game.endReason = 'resigned'; return { game, notice: 'Partie aufgegeben.' }; }, remove: () => { removed += 1; game = null; }, activeGameCount: () => 0 }, { openGame: () => session, onGameFinished: () => { announced += 1; }, onFinishedExit: () => { returned += 1; } }), user = { getUserId: () => 1, getNick: () => 'Alex' };
  events.startComputer(user, { colour: 'blue' }, session); events.onEventReceived(user, 'hog:reversi:resign', {}, session);
  assert.equal(removed, 0); assert.equal(returned, 0); assert.equal(announced, 0); assert.equal(events.hasGame(user), true);
  assert.equal(sent[sent.length - 1].data.phase, 'finished'); assert.equal(sent[sent.length - 1].data.endReason, 'resigned');
  events.onEventReceived(user, 'hog:reversi:lobby', {}, session);
  assert.equal(removed, 1); assert.equal(returned, 1); assert.equal(events.hasGame(user), false);
});
