const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function createMatch(random, now) {
  const context = { HOG: { game: {}, core: {} }, Math, Number, String, Date };
  const root = path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'games', 'knuddelminen', 'domain');
  ['KnuddelminenBoard.js', 'KnuddelminenMatch.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file }));
  for (const file of ['HogStateSync.js', 'HogSessionPublisher.js']) vm.runInNewContext(fs.readFileSync(path.resolve(root, '../../../core', file), 'utf8'), context);
  return { context, board: context.HOG.game.createKnuddelminenBoard(random), match: context.HOG.game.createKnuddelminenMatch(context.HOG.game.createKnuddelminenBoard(random), now) };
}

test('erste Aufdeckung bleibt mitsamt ihren Nachbarn minenfrei', () => {
  const { board } = createMatch(() => 0);
  const field = board.create(8, 8, 10, 27);
  const safe = [27, 18, 19, 20, 26, 28, 34, 35, 36];
  safe.forEach((index) => assert.equal(field.cells[index].mine, false));
  assert.equal(field.cells.filter((cell) => cell.mine).length, 10);
});

test('entscheidet Punktgleichheit über die echten Abschlusszeiten vor der Ranglistenprojektion', () => {
  for (const first of [1, 2]) {
    let tick = 1000;
    const { match } = createMatch(() => 0, () => tick);
    const game = match.start([{ id: 1, nick: 'Anna' }, { id: 2, nick: 'Ben' }], 'easy').game;
    match.reveal(1, 3, 3); match.reveal(2, 3, 3);
    function hitMine(id) {
      const entry = game.players.find(player => player.id === String(id));
      const index = entry.board.cells.findIndex(cell => cell.mine);
      return match.reveal(id, Math.floor(index / 8), index % 8);
    }
    tick = 2000; hitMine(first); assert.equal(game.phase, 'active');
    tick = 3000; hitMine(first === 1 ? 2 : 1);
    assert.equal(game.ranking[0].safeRevealed, game.ranking[1].safeRevealed);
    assert.equal(game.winner, String(first));
    assert.equal(game.ranking[0].id, String(first));
  }
});

test('behält nur bei gleichen Punkten und gleicher Abschlusszeit das echte Unentschieden', () => {
  const { match } = createMatch(() => 0, () => 1000);
  const game = match.start([{ id: 1, nick: 'Anna' }, { id: 2, nick: 'Ben' }], 'easy').game;
  match.reveal(1, 3, 3); match.reveal(2, 3, 3);
  for (const entry of game.players) {
    const index = entry.board.cells.findIndex(cell => cell.mine);
    match.reveal(entry.id, Math.floor(index / 8), index % 8);
  }
  assert.equal(game.phase, 'finished'); assert.equal(game.winner, null);
});

test('räumt alle angebotenen Brettgrößen vollständig und sperrt den fertigen Gewinn', () => {
  for (const difficulty of ['easy', 'normal', 'hard']) {
    const { match } = createMatch(() => 0.37, () => 1000), game = match.start([{ id: 1, nick: 'Anna' }], difficulty).game;
    assert.equal(match.reveal(1, 0, 0).error, undefined);
    const board = game.players[0].board;
    board.cells.forEach((cell, index) => {
      if (!cell.mine && !cell.revealed) assert.equal(match.reveal(1, Math.floor(index / game.difficulty.width), index % game.difficulty.width).error, undefined);
    });
    assert.equal(game.phase, 'finished'); assert.equal(game.winner, '1');
    assert.equal(game.result.outcome, 'cleared'); assert.equal(game.players[0].safeRevealed, board.safeCount);
    assert.ok(match.reveal(1, 0, 0).error); assert.ok(match.flag(1, 0, 1).error);
    assert.ok(JSON.stringify(match.snapshot(game, 1)).length < 9000);
  }
});

test('liefert vollständige Minenduells samt Synchronisierung in allen Größen unter den Versandgrenzen', () => {
  for (const difficulty of ['easy', 'normal', 'hard']) {
    const { match, context } = createMatch(() => 0.43, () => 1000), players = [{ id: '1', nick: 'A'.repeat(30) }, { id: '2', nick: 'B'.repeat(30) }], game = match.start(players, difficulty).game;
    let received = 0; const sessions = {};
    for (const player of players) sessions[player.id] = { sendEvent(type, data) { assert.equal(type, 'hog:knuddelminen:state'); assert.ok(JSON.stringify(data).length <= 9500); received++; } };
    function publish() {
      for (const player of players) {
        const view = match.snapshot(game, player.id, 'Markierung aktualisiert.');
        assert.ok(JSON.stringify(view).length <= 9000); assert.equal(view.opponent.board, null);
      }
      const before = received;
      assert.equal(context.HOG.core.publishSessionState(players, [sessions], 'hog:knuddelminen:state', player => match.snapshot(game, player.id)), 0);
      assert.equal(received - before, 2);
    }
    publish();
    for (const player of players) assert.equal(context.HOG.core.stateSync.recover({ getUserId: () => player.id }, { type: 'hog:knuddelminen:state', force: true }, sessions[player.id]), true);
    for (const player of players) { assert.equal(match.reveal(player.id, 0, 0).error, undefined); publish(); }
    for (const player of players) {
      const board = game.players.find(entry => entry.id === player.id).board;
      for (let index = 0; index < board.cells.length; index++) {
        const cell = board.cells[index];
        if (!cell.revealed) { assert.equal(match.flag(player.id, Math.floor(index / game.difficulty.width), index % game.difficulty.width).error, undefined); publish(); }
      }
      for (let index = 0; index < board.cells.length; index++) {
        const cell = board.cells[index];
        if (!cell.mine && !cell.revealed) {
          if (cell.flagged) match.flag(player.id, Math.floor(index / game.difficulty.width), index % game.difficulty.width);
          assert.equal(match.reveal(player.id, Math.floor(index / game.difficulty.width), index % game.difficulty.width).error, undefined); publish();
        }
      }
    }
    assert.equal(game.phase, 'finished'); assert.ok(received > 100);
  }
});

test('leere Felder decken nur ihre direkten sicheren Nachbarn auf', () => {
  const { board } = createMatch(() => 0.99);
  const field = board.create(8, 8, 10, 0);
  const result = board.reveal(field, 0);
  assert.equal(result.exploded, false);
  assert.equal(result.changed, 4);
  assert.equal(field.cells[10].revealed, false);
});

test('führt zwei getrennte Felder und entscheidet nach sicheren Aufdeckungen', () => {
  let tick = 0;
  const { match } = createMatch(() => 0, () => ++tick);
  const game = match.start([{ id: 1, nick: 'Alex' }, { id: 2, nick: 'Sam' }], 'easy').game;
  const first = match.reveal(1, 3, 3);
  assert.equal(first.error, undefined);
  assert.notEqual(game.players[0].board, game.players[1].board);
  assert.equal(match.snapshot(game, 1).opponent.board, null);
  const resigned = match.resign(2);
  assert.equal(resigned.finished, true);
  assert.equal(resigned.game.winner, '1');
  assert.equal(resigned.game.players[0].safeRevealed, 54);
  assert.equal(resigned.game.ranking[0].total, 54);
});

test('verbietet Markierungen vor der sicheren ersten Aufdeckung', () => {
  const { match } = createMatch(() => 0);
  const game = match.start([{ id: 1, nick: 'Alex' }, { id: 2, nick: 'Sam' }]).game;
  assert.match(match.flag(1, 0, 0).error, /zuerst ein Feld/);
  assert.equal(game.players[0].board, null);
});

test('startet und beendet eine Alleinpartie ohne Gegenspieler', () => {
  let tick = 0;
  const { match } = createMatch(() => 0, () => ++tick);
  const result = match.start([{ id: 1, nick: 'Alex' }], 'easy');
  const game = result.game;
  assert.equal(game.solo, true);
  assert.equal(match.snapshot(game, 1).opponent, null);
  const finished = match.resign(1);
  assert.equal(finished.finished, true);
  assert.equal(finished.game.result.outcome, 'resigned');
  assert.equal(finished.game.winner, null);
});
