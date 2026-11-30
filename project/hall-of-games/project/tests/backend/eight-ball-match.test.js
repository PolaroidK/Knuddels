const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function createMatch() {
  const context = { HOG: { core: { random: { index: () => 0 } }, game: {} } };
  const root = path.resolve(__dirname, '..', '..', 'src', 'backend', 'games', 'billiard');
  const pool = path.resolve(__dirname, '..', '..', 'src', 'backend', 'shared', 'pool');
  ['pool-geometry.js', 'pool-physics-core.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(pool, 'physics', file), 'utf8'), context, { filename: file }));
  ['PoolBoardState.js', 'PoolShotRules.js', 'PoolComputer.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(pool, 'domain', file), 'utf8'), context, { filename: file }));
  ['EightBallPocketRule.js', 'EightBallSnapshot.js', 'EightBallGroupNotice.js', 'EightBallComputerPlanning.js', 'EightBallGameState.js', 'EightBallShotResolver.js', 'EightBallMatch.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(root, 'domain', file), 'utf8'), context, { filename: file }));
  return context.HOG.game.createEightBallMatch();
}

function board(out) {
  const pocketed = Array.isArray(out) ? out : [out];
  return { balls: ['cue'].concat(Array.from({ length: 15 }, (_, index) => index + 1)).map((id) => ({ id, x: 100, y: 100, out: pocketed.includes(id) })) };
}
function call(ball, pocket = 0) { return { callBall: ball, callPocket: pocket }; }
const CUE = { cueX: .635, cueY: .57125 };
function online(match, settings) { return match.startOnline([{ id: 1, nick: 'Alex' }, { id: 2, nick: 'Bea' }], settings).game; }
function finalBall(game) { game.breakShot = false; game.groups = { 1: 'voll', 2: 'halb' }; [1, 2, 3, 4, 5, 6].forEach((ball) => { game.onTable[ball] = false; }); }

test('trennt Matchzustand, Stoßauflösung und öffentliche Match-API', () => {
  const domain = path.resolve(__dirname, '..', '..', 'src', 'backend', 'games', 'billiard', 'domain');
  const state = fs.readFileSync(path.join(domain, 'EightBallGameState.js'), 'utf8');
  const resolver = fs.readFileSync(path.join(domain, 'EightBallShotResolver.js'), 'utf8');
  const match = fs.readFileSync(path.join(domain, 'EightBallMatch.js'), 'utf8');
  assert.match(state, /createEightBallGameState/); assert.match(resolver, /createEightBallShotResolver/);
  assert.match(match, /createEightBallGameState\(\)/); assert.match(match, /createEightBallShotResolver\(state\)/);
  assert.doesNotMatch(match, /function resetRack|function finish\(game, id, shot\)/);
});

test('startet ohne optionale Turnierregeln', () => {
  const game = online(createMatch());
  assert.deepEqual(game.rules, { allFouls: false, callShot: false, safetyShots: false, eightOpposite: false });
});

test('paart zwei Spieler und weist nach dem ersten korrekten Loch Gruppen zu', () => {
  const match = createMatch();
  const game = online(match);
  assert.equal(game.turn, '1');
  assert.ok(match.startShot(1, Object.assign({ dx: 1, dy: 0, power: 70 }, CUE)).game);
  game.breakShot = false;
  const result = match.resolveShot(game, 1, { firstBall: 1, pocketed: [1], pockets: { 1: 0 }, scratch: false, board: board(1), ...call(1) });
  assert.equal(result.game.groups['1'], 'voll');
  assert.equal(result.game.groups['2'], 'halb');
  assert.equal(result.game.turn, '1');
  assert.match(result.notice, /Alex: Volle · Bea: Halbe/);
  assert.equal(match.snapshot(result.game, '1').remaining.voll, 6);
  assert.deepEqual(match.snapshot(result.game, '1').yourBalls, [{ id: 1, onTable: false }, { id: 2, onTable: true }, { id: 3, onTable: true }, { id: 4, onTable: true }, { id: 5, onTable: true }, { id: 6, onTable: true }, { id: 7, onTable: true }]);
});

test('lässt beim Anstoß mit der Acht die regelkonforme Auswahl zu', () => {
  const match = createMatch();
  const game = online(match);
  match.startShot(1, Object.assign({ dx: 1, dy: 0, power: 70 }, CUE));
  const result = match.resolveShot(game, 1, { firstBall: 8, pocketed: [8], scratch: false, board: board(8) });
  assert.equal(result.game, game);
  assert.equal(game.phase, 'active');
  assert.equal(game.onTable[8], false);
  assert.deepEqual(match.snapshot(game, '1').breakChoice.actions, ['rerack', 'spot-eight']);
  const choice = match.resolveBreakChoice(1, 'rerack');
  assert.equal(choice.game.onTable[8], true);
  assert.equal(choice.game.breakShot, true);
});

test('baut ein regelkonformes Rack mit der Acht im Zentrum auf', () => {
  const match = createMatch();
  const game = match.enter(1, 'Alex', 'computer').game;
  const byId = Object.fromEntries(game.board.balls.map((ball) => [ball.id, ball]));
  const radius = .028575 * 1.15, foot = 2.54 * .75, expectedEight = foot + 2 * (radius * Math.sqrt(3) + .0001), expectedBack = foot + 4 * (radius * Math.sqrt(3) + .0001);
  const back = game.board.balls.filter((ball) => ball.x === expectedBack).sort((left, right) => left.y - right.y);
  assert.deepEqual({ x: byId[8].x, y: byId[8].y }, { x: expectedEight, y: CUE.cueY });
  assert.equal(back.length, 5);
  assert.ok(back[0].id >= 1 && back[0].id <= 7);
  assert.ok(back[4].id >= 9 && back[4].id <= 15);
  assert.ok(back[0].y < byId[8].y);
  assert.ok(back[4].y > byId[8].y);
});

test('lässt nach einer beendeten Partie eine neue Partie starten', () => {
  const match = createMatch();
  const first = match.enter(1, 'Alex', 'computer').game;
  first.phase = 'finished';
  const replay = match.enter(1, 'Alex', 'computer');
  assert.equal(replay.started, true);
  assert.notEqual(replay.game.id, first.id);
  assert.equal(replay.game.phase, 'active');
});

test('kein anderer Spieler darf einen laufenden Stoß übernehmen', () => {
  const match = createMatch();
  online(match);
  match.startShot(1, Object.assign({ dx: 1, dy: 0, power: 70 }, CUE));
  assert.match(match.finishShot(2, { firstBall: 1, pocketed: [], scratch: false, board: board() }).error, /nicht aktiv/);
});

test('übernimmt ausschließlich das lokale Stoßergebnis für die Regelentscheidung', () => {
  const match = createMatch();
  const game = online(match);
  const started = match.startShot(1, Object.assign({ dx: 1, dy: 0, power: 70 }, CUE));
  assert.ok(started.shot);
  assert.equal(game.pendingShot, started.shot);
  assert.equal(game.pendingSimulation, null);
  const result = match.finishShot(1, { firstBall: 1, pocketed: [], railBalls: [], scratch: false, board: board() });
  assert.equal(result.game, game);
  assert.equal(game.pendingShot, null);
});

test('übernimmt den vom Client berechneten Tischstand ohne Server-Nachrechnung', () => {
  const match = createMatch();
  const game = online(match);
  match.startShot(1, Object.assign({ dx: 1, dy: 0, power: 70 }, CUE));
  match.finishShot(1, { firstBall: 8, railBalls: [], pocketed: [8], scratch: false, board: board(8) });
  assert.equal(game.phase, 'active');
  assert.equal(game.onTable[8], false);
});

test('lässt die Weiße ohne freie Platzierung nicht versetzen', () => {
  const match = createMatch();
  online(match);
  const result = match.startShot(1, { dx: 1, dy: 0, power: 70, cueX: .6, cueY: CUE.cueY });
  assert.match(result.error, /freier Platzierung/);
});

test('ein Stoß ohne Objektball ist ein Foul und gibt den Zug ab', () => {
  const match = createMatch();
  const game = online(match);
  match.startShot(1, Object.assign({ dx: 1, dy: 0, power: 70 }, CUE));
  const result = match.resolveShot(game, 1, { firstBall: null, pocketed: [], scratch: false, board: board() });
  assert.equal(result.game.turn, '2');
  assert.match(result.notice, /Foul/);
  assert.match(result.notice, /freie Platzierung der Weißen/);
  assert.equal(result.game.ballInHand, '2');
});

test('bewertet einen trockenen Anstoß nicht anhand einer Bandenquote als Foul', () => {
  const match = createMatch();
  const game = online(match);
  const afterBreak = board();
  match.startShot(1, Object.assign({ dx: 1, dy: 0, power: 70 }, CUE));
  const result = match.resolveShot(game, 1, { firstBall: 1, pocketed: [], railBalls: [1, 2, 3], scratch: false, board: afterBreak });
  assert.equal(result.game.ballInHand, null);
  assert.equal(result.game.board, afterBreak);
  assert.equal(result.game.breakShot, false);
  assert.doesNotMatch(result.notice, /Foul/);
});

test('wertet einen Anstoß nach jedem Objektballtreffer ohne Bandenquote', () => {
  const match = createMatch();
  const game = online(match, { strictBreak: true });
  match.startShot(1, Object.assign({ dx: 1, dy: 0, power: 70 }, CUE));
  const result = match.resolveShot(game, 1, { firstBall: 1, pocketed: [], railBalls: [1, 2, 3], scratch: false, board: board() });
  assert.equal(result.game.breakDecision, null);
  assert.equal(result.game.ballInHand, null);
  assert.doesNotMatch(result.notice, /Foul|Ungültiger Anstoß/);
});

test('lässt den Spieler nach einem foulfreien versenkten Anstoß am Tisch', () => {
  const match = createMatch();
  const game = online(match);
  match.startShot(1, Object.assign({ dx: 1, dy: 0, power: 70 }, CUE));
  const result = match.resolveShot(game, 1, { firstBall: 1, pocketed: [1], pockets: { 1: 0 }, scratch: false, board: board(1) });
  assert.equal(result.game.turn, '1');
  assert.equal(result.game.ballInHand, null);
  assert.match(result.notice, /bleibst am Tisch/);
});

test('akzeptiert eine Bande nach dem ersten Objektball', () => {
  const match = createMatch();
  const game = online(match);
  match.startShot(1, Object.assign({ dx: 1, dy: 0, power: 70 }, CUE));
  const result = match.resolveShot(game, 1, { firstBall: 1, pocketed: [], railBalls: [1, 2, 3, 4], scratch: false, board: board() });
  assert.equal(result.game.ballInHand, null);
  assert.equal(result.game.turn, '2');
});

test('beendet einen nicht gespielten Zug nach dem Zeitlimit', () => {
  const match = createMatch();
  const game = online(match);
  game.turnDeadline = Date.now() - 1;
  const result = match.timeout(game);
  assert.equal(result.game.turn, '2');
  assert.equal(result.game.ballInHand, '2');
  assert.match(result.notice, /Zeit abgelaufen/);
});

test('lässt die Zugzeit während rollender Kugeln unangetastet', () => {
  const match = createMatch();
  const game = online(match);
  match.startShot(1, Object.assign({ dx: 1, dy: 0, power: 70 }, CUE));
  const result = match.timeout(game);
  assert.match(result.error, /nicht abgelaufen/);
  assert.equal(game.rolling, true);
  assert.equal(game.turn, '1');
});

test('startet eine Einzelspielerpartie gegen den Computer', () => {
  const match = createMatch();
  const entered = match.enter(1, 'Alex', 'computer');
  assert.equal(entered.started, true);
  assert.equal(entered.computer, true);
  assert.equal(entered.game.players[0].nick, 'Caro (KI)');
  assert.equal(match.snapshot(entered.game, '1').turn, 'opponent');
});

test('der Computer plant einen gültigen eigenen Stoß', () => {
  const match = createMatch();
  const game = match.enter(1, 'Alex', 'computer').game;
  const planner = match.createComputerPlanner(game);
  let shot = null;
  while (!shot) { shot = planner.advance(); }
  const started = match.startComputerShot(game, shot);
  assert.ok(started.shot.power >= 20);
  assert.equal(game.rolling, true);
});

test('begrenzt die Computer-Proben zentral nach Schwierigkeit', () => {
  const context = { HOG: { core: { random: { index: () => 0 } }, game: {} } }, root = path.resolve(__dirname, '..', '..', 'src', 'backend', 'shared', 'pool');
  ['pool-geometry.js', 'pool-physics-core.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(root, 'physics', file), 'utf8'), context));
  ['PoolBoardState.js', 'PoolShotRules.js', 'PoolComputer.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(root, 'domain', file), 'utf8'), context));
  assert.deepEqual(context.HOG.game.poolComputerBudget, { candidates: { easy: 2, medium: 3, hard: 4 }, probeSteps: 600 });
  assert.equal(typeof context.HOG.game.createPoolShotPlanner, 'function');
});

test('überträgt die verbleibende Zugzeit ohne Client-Uhrzeit', () => {
  const match = createMatch();
  const game = online(match);
  game.turnDeadline = Date.now() + 20000;
  const snapshot = match.snapshot(game, '1');
  assert.ok(snapshot.turnRemaining > 19000);
  assert.ok(snapshot.turnRemaining <= 20000);
});

test('markiert bei aktivierter Regel das Loch gegenüber dem letzten eigenen Ball', () => {
  const match = createMatch();
  const game = online(match, { eightOpposite: true });
  finalBall(game);
  match.resolveShot(game, 1, { firstBall: 7, pocketed: [7], pockets: { 7: 0 }, scratch: false, board: board([1, 2, 3, 4, 5, 6, 7]), ...call(7) });
  assert.equal(match.snapshot(game, '1').eightTarget, 5);
  const result = match.resolveShot(game, 1, { firstBall: 8, pocketed: [8], pockets: { 8: 5 }, scratch: false, board: board([1, 2, 3, 4, 5, 6, 7, 8]), ...call(8, 5) });
  assert.equal(result.game.winner, '1');
});

test('bestraft nur die aktivierte Gegenloch-Regel bei einem falschen Acht-Loch', () => {
  const match = createMatch();
  const game = online(match, { eightOpposite: true });
  finalBall(game);
  match.resolveShot(game, 1, { firstBall: 7, pocketed: [7], pockets: { 7: 0 }, scratch: false, board: board([1, 2, 3, 4, 5, 6, 7]), ...call(7) });
  const result = match.resolveShot(game, 1, { firstBall: 8, pocketed: [8], pockets: { 8: 0 }, scratch: false, board: board([1, 2, 3, 4, 5, 6, 7, 8]), ...call(8, 0) });
  assert.equal(result.game.winner, '2');
  assert.match(result.notice, /markierte/);
});
