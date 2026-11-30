const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const domain = path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'games', 'knuddel-aergere-dich-nicht', 'domain');
function create() { const context = { HOG: { game: {}, core: {} }, Math: Object.create(Math) }; context.Math.random = () => 0; ['HogPlayerColours.js', 'HogDice.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(domain, '..', '..', '..', 'core', file), 'utf8'), context, { filename: file })); ['KnuddelAergereDichNichtBoard.js', 'KnuddelAergereDichNichtPlacements.js', 'KnuddelAergereDichNichtEventLog.js', 'KnuddelAergereDichNichtSnapshot.js', 'KnuddelAergereDichNichtMatchIndex.js', 'KnuddelAergereDichNichtMatch.js', 'KnuddelAergereDichNichtComputer.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(domain, file), 'utf8'), context, { filename: file })); return context.HOG.game.createKnuddelAergereDichNichtMatch(context.Math.random); }
function people(count) { return Array.from({ length: count }, (_, index) => ({ id: index + 1, nick: 'P' + (index + 1), colour: ['red', 'yellow', 'blue', 'green'][index] })); }
function finishGame(match, game, computer) {
  let seed = 17, steps = 0;
  while (game.phase !== 'finished' && steps < 5000) {
    const active = game.players[game.turnIndex];
    if (game.phase === 'roll') { seed = (seed * 17 + 11) % 97; match.roll(active.id, seed % 6 + 1); } else { const piece = active.computer ? computer.choose(game, match) : match.legal(game, active, game.dice)[0]; assert.ok(piece); match.move(active.id, piece.id); }
    steps += 1;
  }
  assert.equal(game.phase, 'finished'); assert.ok(steps < 5000);
}

test('setzt nur mit einer 6 eine Figur aus dem Haus und würfelt danach erneut', () => {
  const match = create(), game = match.start(people(2)).game;
  match.roll(1, 6); assert.equal(game.phase, 'move'); assert.equal(game.legal.length, 4);
  match.move(1, game.legal[0]); assert.equal(game.phase, 'roll'); assert.equal(game.turnIndex, 0);
});

test('erzwingt Startfeldraeumen, Herauskommen mit 6 und Schlagen', () => {
  const match = create(), game = match.start(people(2)).game, first = game.players[0], second = game.players[1];
  assert.deepEqual([first.seat, second.seat], [0, 2]);
  first.tokens[0].progress = 0; game.phase = 'roll'; match.roll(1, 2); assert.equal(game.legal.join(','), first.tokens[0].id);
  first.tokens[0].progress = -1; game.phase = 'roll'; match.roll(1, 6); assert.equal(game.legal.length, 4);
  first.tokens[0].progress = 3; second.tokens[0].progress = 24; game.phase = 'roll'; match.roll(1, 1); assert.equal(game.legal.join(','), first.tokens[0].id); match.move(1, first.tokens[0].id); assert.equal(second.tokens[0].progress, -1);
});

test('protokolliert Schlag und Spielerwechsel als einmalige, fortlaufende Ereignisse', () => {
  const match = create(), game = match.start(people(2)).game, first = game.players[0], second = game.players[1];
  first.tokens[0].progress = 3; second.tokens[0].progress = 24; game.phase = 'roll'; game.rollsLeft = 1;
  const rolled = match.roll(first.id, 1), moved = match.move(first.id, first.tokens[0].id), snapshot = match.snapshot(game, first.id);
  assert.equal(Array.from(rolled.events, (event) => event.type).join(','), 'roll');
  assert.equal(Array.from(moved.events, (event) => event.type).join(','), 'move,hit,turn');
  assert.equal(Array.from(snapshot.events, (event) => event.seq).join(','), '1,2,3,4');
  assert.equal(snapshot.last.seq, 4); assert.equal(snapshot.last.type, 'turn'); assert.equal(second.tokens[0].progress, -1);
});

test('erlaubt drei Wuerfe ohne Figur auf der Aussenbahn und exaktes Ziel', () => {
  const match = create(), game = match.start(people(2)).game, first = game.players[0];
  assert.equal(game.rollsLeft, 3); match.roll(1, 1); assert.equal(game.phase, 'roll'); assert.equal(game.rollsLeft, 2);
  first.tokens[0].progress = 41; first.tokens[1].progress = 42; first.tokens[2].progress = 43; first.tokens[3].progress = 38; game.phase = 'roll'; game.rollsLeft = 1; match.roll(1, 6); assert.equal(game.legal.length, 0);
});

test('spielt auf Wunsch bis zum letzten Platz weiter', () => {
  const match = create(), game = match.start(people(2), { finishMode: 'Bis zum letzten Platz' }).game, first = game.players[0], second = game.players[1];
  first.tokens.forEach((token, index) => { token.progress = index === 0 ? 42 : 43; }); game.phase = 'move'; game.dice = 1; game.legal = [first.tokens[0].id];
  match.move(first.id, first.tokens[0].id); assert.equal(first.place, 1); assert.equal(game.phase, 'roll'); assert.equal(game.winner, null);
  second.tokens.forEach((token, index) => { token.progress = index === 0 ? 42 : 43; }); game.phase = 'move'; game.dice = 1; game.legal = [second.tokens[0].id];
  match.move(second.id, second.tokens[0].id); assert.equal(second.place, 2); assert.equal(game.phase, 'finished'); assert.equal(game.winner, first.id);
});

test('spielt vollständige Computer- und Mehrpersonenpartien mit fortlaufender Ereignisfolge', () => {
  const context = { HOG: { game: {}, core: {} }, Math: Object.create(Math) }, files = ['KnuddelAergereDichNichtBoard.js', 'KnuddelAergereDichNichtPlacements.js', 'KnuddelAergereDichNichtEventLog.js', 'KnuddelAergereDichNichtSnapshot.js', 'KnuddelAergereDichNichtMatchIndex.js', 'KnuddelAergereDichNichtMatch.js', 'KnuddelAergereDichNichtComputer.js'];
  context.Math.random = () => .4; ['HogPlayerColours.js', 'HogDice.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(domain, '..', '..', '..', 'core', file), 'utf8'), context, { filename: file })); files.forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(domain, file), 'utf8'), context, { filename: file }));
  [[people(2), true], [people(3), false]].forEach(([players, withComputer]) => { const match = context.HOG.game.createKnuddelAergereDichNichtMatch(context.Math.random), computer = context.HOG.game.createKnuddelAergereDichNichtComputer(), game = match.start(players).game; if (withComputer) { game.players[1].computer = true; } finishGame(match, game, computer); assert.equal(game.last.seq, game.eventSeq); });
});

test('liefert zentrale Assets, Farbwahl und Client-Animationen', () => {
  const root = path.resolve(__dirname, '..', '..', '..', 'src'), html = fs.readFileSync(path.join(root, 'client', 'games', 'knuddel-aergere-dich-nicht', 'index.html'), 'utf8'), client = fs.readFileSync(path.join(root, 'client', 'games', 'knuddel-aergere-dich-nicht', 'app', 'knuddel-aergere-dich-nicht-game.js'), 'utf8'), lobby = fs.readFileSync(path.join(root, 'backend', 'games', 'knuddel-aergere-dich-nicht', 'ui', 'HogKnuddelAergereDichNichtLobby.js'), 'utf8'), events = fs.readFileSync(path.join(root, 'backend', 'games', 'knuddel-aergere-dich-nicht', 'ui', 'HogKnuddelAergereDichNichtEvents.js'), 'utf8');
  const board = ['geometry', 'board'].map(name => fs.readFileSync(path.join(root, 'client', 'games', 'knuddel-aergere-dich-nicht', 'app', 'knuddel-aergere-dich-nicht-' + name + '.js'), 'utf8')).join('\n');
  assert.match(html, /hog-dice-arena\.css/); assert.match(client, /HogVictory\.play/); assert.match(html, /hog-event-playback\.js/); assert.match(client, /HogEventPlayback\.create/); assert.match(client, /Zug wird angezeigt/); assert.match(client, /playback\.request\(HogAergereTransport\.roll, 'roll'\)/); assert.match(client, /HogDiceArena\.roll/); assert.match(board, /var trackPositions/); assert.match(board, /goalPositions/); assert.match(board, /cornerWords/); assert.match(board, /81\.42/); assert.match(board, /in-house/); assert.match(board, /function pathFor/); assert.match(board, /moving-token/); assert.match(board, /idle-house/); assert.match(board, /house-emblem/); assert.match(board, /event\.type === 'hit'/); assert.match(events, /BOT_ROLL_START_DELAY = HOG\.core\.computerTurns\.thinkDelay\(\)/); assert.match(events, /BOT_ROLL_PAUSE = HOG\.core\.computerTurns\.thinkDelay\(\)/); assert.match(lobby, /playerColours\.option\('standard', 'red'\)/);
  assert.ok(fs.existsSync(path.join(root, 'client', 'assets', 'game-art', 'knuddel-aergere-dich-nicht-card.png')));
});
