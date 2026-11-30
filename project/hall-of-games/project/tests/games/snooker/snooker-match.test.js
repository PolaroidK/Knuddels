const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function createMatch() {
  const context = { HOG: { core: { random: { index: () => 0 } }, game: {} } };
  const pool = path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'shared', 'pool');
  const snooker = path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'games', 'snooker');
  ['pool-geometry.js', 'pool-physics-core.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(pool, 'physics', file), 'utf8'), context, { filename: file }));
  ['PoolBoardState.js', 'PoolComputer.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(pool, 'domain', file), 'utf8'), context, { filename: file }));
  ['SnookerRack.js', 'SnookerGameState.js', 'SnookerSnapshot.js', 'SnookerShotResolver.js', 'SnookerComputerPlanning.js', 'SnookerMatch.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(snooker, 'domain', file), 'utf8'), context, { filename: file }));
  return context.HOG.game.createSnookerMatch();
}

const CUE = { cueX: .635 - .028575 * 1.15 * 3, cueY: .57125 - .028575 * 1.15 * 2 };
function online(match) { return match.startOnline([{ id: 1, nick: 'Alex' }, { id: 2, nick: 'Bea' }]).game; }
function result(game, firstBall, pocketed) { const pocket = new Set(pocketed || []); return { firstBall, pocketed: pocketed || [], railBalls: [], scratch: false, board: { balls: game.board.balls.map((ball) => ({ id: ball.id, x: ball.x, y: ball.y, out: pocket.has(ball.id) })) } }; }
function start(match) { return match.startShot(1, Object.assign({ dx: 1, dy: 0, power: 70 }, CUE)); }

test('legt fünfzehn Rote und die sechs Farben auf ihre festen Snooker-Spots', () => {
  const game = online(createMatch());
  assert.equal(game.board.balls.filter((ball) => String(ball.id).startsWith('red-')).length, 15);
  assert.equal(game.board.balls.length, 22);
  assert.ok(game.board.balls.find((ball) => ball.id === 'black').x > game.board.balls.find((ball) => ball.id === 'pink').x);
});

test('stellt die Weiße frei hinter der Baulklinie auf, ohne eine Farbe zu überlagern', () => {
  const game = online(createMatch()), cue = game.board.balls[0], radius = .028575 * 1.15;
  assert.ok(cue.x < .635);
  game.board.balls.forEach((ball, index, balls) => {
    balls.slice(index + 1).forEach((other) => {
      assert.ok(Math.hypot(ball.x - other.x, ball.y - other.y) >= radius * 2,
        ball.id + ' überlagert ' + other.id);
    });
  });
});

test('wertet Rot und anschließende Farbe, setzt die Farbe zurück und lässt den Spieler fortsetzen', () => {
  const match = createMatch(), game = online(match);
  start(match); let turn = match.finishShot(1, result(game, 'red-1', ['red-1']));
  assert.equal(turn.game.scores['1'], 1); assert.equal(turn.game.expected, 'colour'); assert.equal(turn.game.turn, '1');
  start(match); turn = match.finishShot(1, result(game, 'black', ['black']));
  assert.equal(turn.game.scores['1'], 8); assert.equal(turn.game.expected, 'red'); assert.equal(turn.game.onTable.black, true);
});

test('ahndet falschen Erstkontakt mit mindestens vier Punkten für den Gegner', () => {
  const match = createMatch(), game = online(match);
  start(match); const turn = match.finishShot(1, result(game, 'black', []));
  assert.ok(turn.game.scores['2'] >= 4); assert.equal(turn.game.scores['2'], 7); assert.equal(turn.game.turn, '2'); assert.match(turn.notice, /Foul/);
});

test('beginnt nach verfehlter Farbe, Foul und Zeitablauf den neuen Zug wieder mit Rot', () => {
  for (const ending of ['miss', 'foul', 'timeout']) {
    const match = createMatch(), game = online(match);
    start(match); match.finishShot(1, result(game, 'red-1', ['red-1']));
    if (ending === 'timeout') { match.timeout(game); }
    else { start(match); match.finishShot(1, result(game, ending === 'foul' ? 'red-2' : 'yellow', [])); }
    assert.equal(game.turn, '2', ending);
    assert.equal(game.expected, 'red', ending);
  }
});

test('beginnt nach verfehlter Farbe zur letzten Roten mit der Schlussfarbe Gelb', () => {
  const match = createMatch(), game = online(match);
  Object.keys(game.onTable).filter(id => id.startsWith('red-') && id !== 'red-1').forEach(id => { game.onTable[id] = false; });
  start(match); match.finishShot(1, result(game, 'red-1', ['red-1']));
  start(match); match.finishShot(1, result(game, 'blue', []));
  assert.equal(game.turn, '2'); assert.equal(game.expected, 'yellow');
});

test('räumt nach der letzten Roten die Farben von Gelb bis Schwarz ab', () => {
  const match = createMatch(), game = online(match);
  Object.keys(game.onTable).filter((id) => id.startsWith('red-')).forEach((id) => { game.onTable[id] = false; }); game.expected = 'yellow';
  ['yellow', 'green', 'brown', 'blue', 'pink', 'black'].forEach((ball) => { start(match); match.finishShot(1, result(game, ball, [ball])); });
  assert.equal(game.phase, 'finished'); assert.equal(game.winner, '1'); assert.equal(game.scores['1'], 27);
});
