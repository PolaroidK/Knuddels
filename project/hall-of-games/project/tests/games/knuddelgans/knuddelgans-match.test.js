const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..', '..', '..', 'src');
const domain = path.join(root, 'backend', 'games', 'knuddelgans', 'domain');
function setup() { const context = { HOG: { game: {}, core: {} }, Math: Object.create(Math) }; context.Math.random = () => .2; ['HogPlayerColours.js', 'HogDice.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(root, 'backend', 'core', file), 'utf8'), context, { filename: file })); ['KnuddelgansRules.js', 'KnuddelgansSnapshot.js', 'KnuddelgansTurns.js','KnuddelgansMoves.js','KnuddelgansMatch.js', 'KnuddelgansComputer.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(domain, file), 'utf8'), context, { filename: file })); return { rules: context.HOG.game.createKnuddelgansRules(), create: context.HOG.game.createKnuddelgansMatch, computer: context.HOG.game.createKnuddelgansComputer }; }
function players(count = 2) { return Array.from({ length: count }, (_, index) => ({ id: index + 1, nick: 'P' + (index + 1), colour: ['red', 'yellow', 'blue', 'green'][index] })); }
function turn(game, entry) { game.turnIndex = game.players.indexOf(entry); game.phase = 'roll'; }

test('hält alle Spielstände bis zum Ende langer Zwei- und Vierpersonenpartien unter der Versandgrenze', () => {
  for (const count of [2, 4]) {
    const { rules, create } = setup(), match = create(rules), people = players(count).map((entry, index) => ({ ...entry, id: String(1000000000 + index), nick: 'Mobilprüfung Spieler ' + (index + 1) })), game = match.start(people).game;
    let seed = 7, steps = 0;
    while (game.phase !== 'finished' && steps++ < 300) {
      seed = (seed * 17 + 11) % 97; const die = seed % 6 + 1;
      assert.ok(!match.roll(game.players[game.turnIndex].id, [die, (die + 2) % 6 + 1]).error);
      for (const entry of game.players) { const view = match.snapshot(game, entry.id); assert.ok(JSON.stringify(view).length <= 9000); assert.ok(view.events.length <= 12); assert.equal(view.events.at(-1).seq, game.eventSeq); assert.equal(view.players[0].position, game.players[0].position); }
    }
    assert.equal(game.phase, 'finished'); assert.ok(game.events.length > 12, 'Der vollständige Serververlauf bleibt erhalten.');
  }
});

test('definiert alle dreizehn Gänse- und sieben Ereignisfelder', () => {
  const { rules } = setup();
  assert.equal(rules.finish, 63); assert.equal(rules.geese.length, 13);
  [5,9,14,18,23,27,32,36,41,45,50,54,59].forEach((field) => assert.equal(rules.type(field), 'goose'));
  assert.equal(rules.type(6), 'bridge'); assert.equal(rules.type(19), 'inn'); assert.equal(rules.type(31), 'well'); assert.equal(rules.type(42), 'maze'); assert.equal(rules.type(52), 'prison'); assert.equal(rules.type(58), 'death'); assert.equal(rules.type(63), 'goal');
});

test('Gans zieht dieselbe Augenzahl noch einmal und behält den Zug', () => {
  const { rules, create } = setup(), match = create(rules), game = match.start(players()).game, first = game.players[0];
  match.roll(first.id, [2, 3]);
  assert.equal(first.position, 10); assert.equal(game.phase, 'roll'); assert.equal(game.players[game.turnIndex], first); assert.ok(game.events.some((event) => event.type === 'gooseMove'));
});

test('Brücke, Herberge, Labyrinth und Tod lösen ihre festen Folgen aus', () => {
  const { rules, create } = setup(), match = create(rules), game = match.start(players()).game, first = game.players[0];
  first.position = 1; first.firstRoll = false; match.roll(first.id, [2, 3]); assert.equal(first.position, 12); assert.equal(first.skipTurns, 1);
  turn(game, first); first.position = 14; match.roll(first.id, [2, 3]); assert.equal(first.position, 19); assert.equal(first.skipTurns, 1);
  turn(game, first); first.position = 37; match.roll(first.id, [2, 3]); assert.equal(first.position, 30);
  turn(game, first); first.position = 53; match.roll(first.id, [2, 3]); assert.equal(first.position, 1);
});

test('Brunnen und Gefängnis lösen wartende Knuddel durch Ankunft ab', () => {
  const { rules, create } = setup(), match = create(rules), game = match.start(players()).game, first = game.players[0], second = game.players[1];
  first.position = 31; first.firstRoll = false; second.position = 26; second.firstRoll = false; turn(game, second); match.roll(second.id, [2, 3]); assert.equal(second.position, 31); assert.equal(first.position, 26);
  first.position = 52; second.position = 47; turn(game, second); match.roll(second.id, [2, 3]); assert.equal(second.position, 52); assert.equal(first.position, 47);
});

test('tauscht auf gewöhnlichen Feldern die Plätze und prallt am Ziel zurück', () => {
  const { rules, create } = setup(), match = create(rules), game = match.start(players()).game, first = game.players[0], second = game.players[1];
  first.position = 20; second.position = 15; first.firstRoll = second.firstRoll = false; turn(game, second); match.roll(second.id, [2, 3]); assert.equal(second.position, 20); assert.equal(first.position, 15);
  turn(game, second); second.position = 61; match.roll(second.id, [4, 5]); assert.equal(second.position, 56); assert.match(game.events.filter((event) => event.type === 'move').at(-1).notice, /prallt/);
});

test('behandelt die beiden ersten Neunen regelkorrekt', () => {
  [[3,6,26],[4,5,53]].forEach(([left, right, target]) => { const { rules, create } = setup(), match = create(rules), game = match.start(players()).game, first = game.players[0]; match.roll(first.id, [left, right]); assert.equal(first.position, target); assert.ok(game.events.some((event) => event.type === 'firstNine')); });
});

test('Computer würfelt ausschließlich über den autoritativen Matchzug', () => {
  const { rules, create, computer } = setup(), match = create(rules), game = match.start([{ id: 1, nick: 'Mensch', colour: 'red' }, { id: 'bot', nick: 'KI', colour: 'blue', computer: true }]).game, bot = game.players[1];
  turn(game, bot); const result = computer().roll(match, bot); assert.equal(result.game, game); assert.ok(Array.isArray(result.events[0].dice)); assert.equal(result.events[0].dice.length, 2);
});

test('hält Snapshot- und Transportpayloads klein sowie alle sichtbaren Assets paketbezogen', () => {
  const { rules, create } = setup(), match = create(rules), game = match.start(players(4)).game, state = match.snapshot(game, game.players[0].id);
  const coordinates = { window: {} };
  assert.ok(JSON.stringify(state).length < 9000); ['index.html','app/knuddelgans-game.js','app/knuddelgans-board.js','app/knuddelgans-motion.js','app/knuddelgans-field-coordinates.js','styles/knuddelgans.css'].forEach((file) => assert.ok(fs.existsSync(path.join(root, 'client', 'games', 'knuddelgans', file))));
  vm.runInNewContext(fs.readFileSync(path.join(root, 'client', 'games', 'knuddelgans', 'app', 'knuddelgans-field-coordinates.js'), 'utf8'), coordinates); vm.runInNewContext(fs.readFileSync(path.join(root, 'client', 'games', 'knuddelgans', 'app', 'knuddelgans-motion.js'), 'utf8'), coordinates); assert.equal(coordinates.window.HogGansFieldCoordinates.length, 63); assert.equal(coordinates.window.HogGansStartCoordinate[0], 10.598); assert.equal(coordinates.window.HogGansStartCoordinate[1], 86.614); assert.deepEqual(Array.from(coordinates.window.HogGansMotion.steps(5, 9)), [6,7,8,9]); assert.deepEqual(Array.from(coordinates.window.HogGansMotion.steps(42, 30)), [41,40,39,38,37,36,35,34,33,32,31,30]); assert.ok(coordinates.window.HogGansMotion.duration({ clientWidth: 700 }, 5, 6) >= 180); assert.equal(coordinates.window.HogGansMotion.landing('gooseMove'), 90);
  const board = fs.readFileSync(path.join(root, 'client', 'games', 'knuddelgans', 'app', 'knuddelgans-board.js'), 'utf8'), css = fs.readFileSync(path.join(root, 'client', 'games', 'knuddelgans', 'styles', 'knuddelgans.css'), 'utf8') + fs.readFileSync(path.join(root, 'client', 'games', 'knuddelgans', 'styles', 'knuddelgans-board.css'), 'utf8');
  assert.match(css, /knuddelgans-board-v10\.png/); assert.match(css, /\.field-action\s*\{/); assert.match(css, /min-height:\s*58px/); assert.match(board, /function action/); assert.match(board, /function announce/); assert.match(board, /eventFields\[position] && count === 1/); assert.match(board, /function place\(token, target\)/);
  const rendered = { window: {}, document: { createElement: () => ({ style: {}, dataset: {}, classList: { values: {}, toggle(name, value) { this.values[name] = value; }, remove() {} } }) } }, rootNode = { children: [], appendChild(item) { this.children.push(item); } };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'client', 'games', 'knuddelgans', 'app', 'knuddelgans-field-coordinates.js'), 'utf8'), rendered); vm.runInNewContext(fs.readFileSync(path.join(root, 'client', 'games', 'knuddelgans', 'app', 'knuddelgans-motion.js'), 'utf8'), rendered); vm.runInNewContext(board, rendered);
  rendered.window.HogGansBoard.render(rootNode, { players: [{ id: 'bridge', nick: 'Brücke', colour: 'red', active: true, position: 6 }] }); assert.equal(rootNode.children[0].classList.values['event-token'], true); assert.notEqual(rootNode.children[0].style.left, rendered.window.HogGansFieldCoordinates[5][0] + '%'); assert.notEqual(rootNode.children[0].style.top, rendered.window.HogGansFieldCoordinates[5][1] + '%');
  const clientGame = fs.readFileSync(path.join(root, 'client', 'games', 'knuddelgans', 'app', 'knuddelgans-game.js'), 'utf8'), index = fs.readFileSync(path.join(root, 'client', 'games', 'knuddelgans', 'index.html'), 'utf8'), arena = fs.readFileSync(path.join(root, 'client', 'app', 'hog-dice-arena.js'), 'utf8');
  assert.match(clientGame, /HogDiceArena\.roll\(\{ board: byId\('board-viewport'\), values: event\.dice, colours: actor\.colour/); assert.match(clientGame, /HogDiceArena\.clear\(\)/); assert.match(clientGame, /HogGansBoard\.announce/); assert.match(clientGame, /HogEventPlayback\.create/); assert.match(index, /hog-dice-arena\.js/); assert.doesNotMatch(index, /hog-board-dice-throw\.js/); assert.doesNotMatch(index, /id="dice"/); assert.match(arena, /function estimate\(count, options\)/);
});
