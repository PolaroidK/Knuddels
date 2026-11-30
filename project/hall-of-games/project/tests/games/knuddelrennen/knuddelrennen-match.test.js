const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..', '..', '..', 'src');
const domain = path.join(root, 'backend', 'games', 'knuddelrennen', 'domain');
function setup() {
  const context = { HOG: { game: {}, core: {} }, Math: Object.create(Math) };
  context.Math.random = () => .2;
  ['HogPlayerColours.js', 'HogDice.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(root, 'backend', 'core', file), 'utf8'), context, { filename: file }));
  ['KnuddelrennenRules.js', 'KnuddelrennenSnapshot.js', 'KnuddelrennenMatch.js', 'KnuddelrennenComputer.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(domain, file), 'utf8'), context, { filename: file }));
  const rules = context.HOG.game.createKnuddelrennenRules();
  return { rules, match: context.HOG.game.createKnuddelrennenMatch(rules), computer: context.HOG.game.createKnuddelrennenComputer(rules) };
}
function players(count = 2) { return Array.from({ length: count }, (_, index) => ({ id: index + 1, nick: 'P' + (index + 1), colour: ['orange', 'blue', 'green', 'purple'][index] })); }
function draft(match, game, lanes) { lanes.forEach((lane, index) => { const result = match.chooseLane(game.players[index].id, lane); assert.ok(!result.error); }); }
function eventSetup() {
  const timers = [], context = { HOG: { game: {}, core: { computerTurns: { thinkDelay: () => 0 }, openGameTables() {}, publishSessionState() {} }, ui: {} }, Date: { now: () => 1000 }, Math, clearTimeout() {}, setTimeout(work, delay) { timers.push({ work, delay }); return { unref() {} }; } };
  ['HogPlayerColours.js', 'HogDice.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(root, 'backend', 'core', file), 'utf8'), context, { filename: file }));
  ['KnuddelrennenRules.js', 'KnuddelrennenSnapshot.js', 'KnuddelrennenMatch.js', 'KnuddelrennenComputer.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(domain, file), 'utf8'), context, { filename: file }));
  vm.runInNewContext(fs.readFileSync(path.join(root, 'backend', 'games', 'knuddelrennen', 'ui', 'HogKnuddelrennenEvents.js'), 'utf8'), context, { filename: 'HogKnuddelrennenEvents.js' });
  const rules = context.HOG.game.createKnuddelrennenRules(), match = context.HOG.game.createKnuddelrennenMatch(rules);
  return { match, timers, events: context.HOG.ui.createKnuddelrennenEvents(match, rules, {}) };
}
function user(id) { return { getUserId: () => id, getNick: () => 'P' + id }; }

test('definiert die elf symmetrischen Rennbahnen und ihre Würfelwahrscheinlichkeiten', () => {
  const { rules } = setup();
  assert.deepEqual(Array.from(rules.sums), [2,3,4,5,6,7,8,9,10,11,12]);
  assert.equal(rules.length(2), 2); assert.equal(rules.length(7), 12); assert.equal(rules.length(12), 2);
  assert.equal(rules.chance(2), 1); assert.equal(rules.chance(7), 6); assert.equal(rules.chance(12), 1);
  rules.sums.forEach((sum) => assert.equal(rules.length(sum) / rules.chance(sum), 2));
});

test('lässt die Spielenden Bahnen abwechselnd draften und reserviert jede Bahn genau einmal', () => {
  const { match } = setup(), game = match.start(players(3)).game;
  assert.equal(game.phase, 'draft'); assert.equal(match.chooseLane(game.players[0].id, 7).game.lanes[7], '1');
  assert.match(match.chooseLane(game.players[1].id, 7).error, /nicht verfügbar/);
  match.chooseLane(game.players[1].id, 6); match.chooseLane(game.players[2].id, 8);
  assert.equal(game.phase, 'roll'); assert.equal(game.players[0].lane, 7); assert.equal(game.players[2].lane, 8);
});

test('bewegt nur den Besitzer der passenden Summe und beendet die Partie am Ziel', () => {
  const { rules, match } = setup(), game = match.start(players()).game;
  draft(match, game, [7, 6]); match.roll('1', [1, 6]);
  assert.equal(game.players[0].position, 1); assert.equal(game.players[1].position, 0);
  game.turnIndex = 0; game.phase = 'roll'; game.players[0].position = rules.length(7) - 1; match.roll('1', [1, 6]);
  assert.equal(game.phase, 'finished'); assert.equal(game.winner, '1'); assert.ok(game.events.some((event) => event.type === 'finish'));
});

test('die drei KI-Stufen wählen nur freie Bahnen und die starke KI bevorzugt die Sieben', () => {
  const { rules, match, computer } = setup();
  ['easy', 'medium', 'hard'].forEach((level) => {
    const game = match.start([{ id: level + '-human', nick: 'Mensch', colour: 'orange' }, { id: level + '-bot', nick: 'KI', colour: 'blue', computer: true }]).game;
    match.chooseLane(game.players[0].id, 2); computer.draft(match, game, game.players[1], level);
    assert.ok(rules.length(game.players[1].lane));
  });
  const hard = match.getGame('hard-bot');
  assert.equal(hard.players[1].lane, 7);
});

test('überspringt einen Ausstieg während des Drafts und startet erst nach der letzten Bahnauswahl', () => {
  const { match } = setup(), game = match.start(players(3)).game;
  match.chooseLane('1', 7); match.resign('2');
  assert.equal(game.phase, 'draft'); assert.equal(game.players[2].id, game.players[game.turnIndex].id);
  match.chooseLane('3', 6);
  assert.equal(game.phase, 'roll'); assert.equal(game.players[0].id, game.players[game.turnIndex].id);
});

test('lässt nach Aufgabe der ersten Person die erste aktive Person das Rennen eröffnen', () => {
  const { match } = setup(), game = match.start(players(3)).game;
  match.resign('1'); match.chooseLane('2', 7); match.chooseLane('3', 6);
  assert.equal(game.phase, 'roll'); assert.equal(game.players[game.turnIndex].id, '2');
  assert.ok(!match.roll('2', [1, 6]).error);
});

test('sichert auch den Draft mit Zeitlimit und vergibt eine freie Bahn', () => {
  const { events, match, timers } = eventSetup(), session = { sendEvent() {} };
  events.startComputer(user(1), { timeout: true, playerCount: 2, colour: 'orange', level: 'medium' }, session);
  const game = match.getGame('1');
  assert.equal(game.phase, 'draft'); assert.equal(timers.length, 1); assert.equal(timers[0].delay, 30000);
  timers[0].work();
  assert.ok(game.players[0].lane); assert.notEqual(game.players[0].lane, game.players[1].lane);
});

test('vergibt bei parallelen Computerpartien eindeutige Bot-IDs', () => {
  const { events, match } = eventSetup(), session = { sendEvent() {} };
  const first = events.startComputer(user(1), { playerCount: 2, colour: 'orange', level: 'medium' }, session);
  const second = events.startComputer(user(2), { playerCount: 2, colour: 'blue', level: 'medium' }, session);
  assert.ok(first.game); assert.ok(second.game); assert.notEqual(match.getGame('1').players[1].id, match.getGame('2').players[1].id);
});

test('hält Snapshot und Spielpaket inklusive PNG-Brett paketbezogen und klein', () => {
  const { match } = setup(), game = match.start(players(4)).game, state = match.snapshot(game, '1');
  const client = path.join(root, 'client', 'games', 'knuddelrennen'); const assets = path.join(root, 'client', 'assets');
  assert.ok(JSON.stringify(state).length < 9000);
  ['index.html', 'app/knuddelrennen-game.js', 'app/knuddelrennen-board.js', 'app/knuddelrennen-lane-coordinates.js', 'styles/knuddelrennen.css'].forEach((file) => assert.ok(fs.existsSync(path.join(client, file))));
  ['boards/knuddelrennen-raceboard-v1.png', 'boards/knuddelrennen-raceboard-v2.png', 'boards/knuddelrennen-progress-hole-v1.png', 'game-art/knuddelrennen.png', 'nicklist/knuddelrennen.png'].forEach((file) => assert.ok(fs.existsSync(path.join(assets, file))));
  const coordinates = { window: {} }; vm.runInNewContext(fs.readFileSync(path.join(client, 'app', 'knuddelrennen-lane-coordinates.js'), 'utf8'), coordinates);
  assert.equal(Object.keys(coordinates.window.HogRennenLanes).length, 11); assert.equal(coordinates.window.HogRennenLanes[7].slots.length, 13);
  Object.keys(coordinates.window.HogRennenLanes).forEach((sum) => { const route = coordinates.window.HogRennenLanes[sum]; assert.equal(route.slots.length, (Math.abs(Number(sum) - 7) * -2) + 13); assert.ok(route.slots.slice(1).every((x, index, values) => x > route.slots[0] + 5 && x < 85 && (!index || x > values[index - 1]))); });
  const html = fs.readFileSync(path.join(client, 'index.html'), 'utf8'), board = fs.readFileSync(path.join(client, 'app', 'knuddelrennen-board.js'), 'utf8'), css = fs.readFileSync(path.join(client, 'styles', 'knuddelrennen.css'), 'utf8');
  assert.match(html, /channel-theme\.js/); assert.match(html, /jede Mulde ist ein Treffer/); assert.match(board, /Treffern bis zum Ziel/); assert.doesNotMatch(board, /race-hole|lane-label/); assert.match(board, /function animate/); assert.match(css, /knuddelrennen-raceboard-v2\.png/); assert.match(css, /rennen-run/);
  const popup = require('../../support/backend-views').openConfiguredPopup('games/knuddelrennen/ui/HogKnuddelrennenOverlay.js', 'createKnuddelrennenOverlay');
  assert.deepEqual([popup.width, popup.height], [1000, 820]);
  assert.doesNotMatch(css, /minmax\(0,1fr\) auto auto/);
});
