const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function match() {
  const context = { HOG: { game: {} } }, root = path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'games', 'knuddelmuehle');
  vm.runInNewContext(fs.readFileSync(path.join(root, 'domain', 'KnuddelmuehleGeometry.js'), 'utf8'), context);
  vm.runInNewContext(fs.readFileSync(path.join(root, 'domain', 'KnuddelmuehleSnapshot.js'), 'utf8'), context);
  vm.runInNewContext(fs.readFileSync(path.join(root, 'domain', 'KnuddelmuehleMatch.js'), 'utf8'), context);
  return context.HOG.game.createKnuddelmuehleMatch();
}
function game() { const rules = match(), started = rules.start([{ id: 1, nick: 'Alex', colour: 'blue' }, { id: 2, nick: 'Bea', colour: 'red' }]); return { rules, game: started.game }; }
function computer() {
  const context = { HOG: { core: {}, game: {} } }, root = path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'games', 'knuddelmuehle'), backend = path.resolve(__dirname, '..', '..', '..', 'src', 'backend');
  vm.runInNewContext(fs.readFileSync(path.join(backend, 'core', 'HogAiLevels.js'), 'utf8'), context);
  ['KnuddelmuehleGeometry.js', 'KnuddelmuehleSnapshot.js', 'KnuddelmuehleMatch.js', 'KnuddelmuehleComputer.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(root, 'domain', file), 'utf8'), context));
  return { rules: context.HOG.game.createKnuddelmuehleMatch(), bot: context.HOG.game.createKnuddelmuehleComputer() };
}

test('liefert die vollständige Mühlegeometrie', () => {
  const rules = match(), degrees = rules.geometry.neighbours.map((items) => items.length);
  assert.equal(rules.geometry.neighbours.length, 24); assert.equal(rules.geometry.mills.length, 16);
  assert.equal(degrees.filter((value) => value === 4).length, 4); assert.equal(degrees.filter((value) => value === 3).length, 8); assert.equal(degrees.filter((value) => value === 2).length, 12);
});
test('setzt abwechselnd, sperrt ungültige Punkte und projiziert nur legale Eingaben', () => {
  const { rules, game: active } = game(); assert.match(rules.place(2, 0).error, /nicht am Zug/); assert.match(rules.place(1, -1).error, /verfügbar/); rules.place(1, 0); assert.equal(active.turn, '2'); assert.match(rules.place(2, 0).error, /verfügbar/); assert.equal(rules.snapshot(active, 1).legal, null); assert.deepEqual(rules.snapshot(active, 2).legal, { type: 'place', points: Array.from({ length: 23 }, (_, i) => i + 1) });
});
test('fordert nach einer Mühle ein Entfernen und schützt geschlossene gegnerische Mühlen', () => {
  const { rules, game: active } = game(); active.board[0] = active.board[1] = 1; active.board[8] = active.board[9] = active.board[10] = active.board[14] = 2; active.players[0].toPlace = 1; active.players[1].toPlace = 0; active.turn = '1'; const result = rules.place(1, 2); assert.equal(result.mill, true); assert.equal(rules.snapshot(active, 1).legal.type, 'remove'); assert.equal(rules.snapshot(active, 1).legal.points.includes(8), false); assert.match(rules.capture(1, 8).error, /darfst/);
});
test('erlaubt Springen genau mit drei Knuddeln und hält Schnappschüsse klein', () => {
  const { rules, game: active } = game(); active.players.forEach((entry) => { entry.toPlace = 0; }); active.board[0] = active.board[1] = active.board[2] = 1; active.board[8] = active.board[9] = active.board[10] = active.board[11] = 2; active.turn = '1'; const view = rules.snapshot(active, 1); assert.equal(view.legal.type, 'fly'); assert.ok(view.legal.moves['0'].includes(23)); assert.ok(JSON.stringify(view).length < 3000);
});
test('der Computer plant in jeder Stärke einen echten legalen Zug', () => {
  ['easy', 'medium', 'hard'].forEach((level) => { const { rules, bot } = computer(), active = rules.start([{ id: 1, nick: 'Alex' }, { id: 2, nick: 'Computer', computer: true }]).game; rules.place(1, 0); const planned = bot.plan(active, level), result = planned.action.type === 'place' ? rules.place(2, planned.action.point) : rules.move(2, planned.action.from, planned.action.to); assert.equal(result.error, undefined); assert.equal(planned.removal, null); });
});
test('lädt die gemeinsame Palette, das echte Brett-PNG und alle Knuddelvorlagen', () => {
  const root = path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knuddelmuehle'), assets = path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'assets', 'figures', 'full'), html = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), client = fs.readFileSync(path.join(root, 'app', 'knuddelmuehle-game.js'), 'utf8'), lobby = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'games', 'knuddelmuehle', 'ui', 'HogKnuddelmuehleLobby.js'), 'utf8'), positions = JSON.parse(fs.readFileSync(path.join(root, 'app', 'knuddelmuehle-points.js'), 'utf8').match(/positions = (\[\[.*\]\]);/)[1]); assert.match(html, /channel-theme\.js/); assert.match(lobby, /HOG\.core\.playerColours\.option\('standard', 'red'\)/); assert.match(client, /assets\/figures\/full\/knuddel-/); assert.match(fs.readFileSync(path.join(root, 'styles', 'knuddelmuehle.css'), 'utf8'), /muehle-board-hog\.png/); assert.deepEqual(positions, [[5.18,5.18],[50,5.18],[94.82,5.18],[94.82,47.68],[94.82,90.71],[50,90.71],[5.18,90.71],[5.18,47.68],[19.82,18.93],[50,18.93],[80.36,18.93],[80.36,47.68],[80.36,76.61],[50,76.61],[19.82,76.61],[19.82,47.68],[34.29,32.86],[50,32.86],[65.71,32.86],[65.71,47.68],[65.71,62.68],[50,62.68],[34.29,62.68],[34.29,47.68]]); ['blue','green','orange','pink','purple','red','turquoise','yellow'].forEach((colour) => assert.equal(fs.existsSync(path.join(assets, 'knuddel-' + colour + '.png')), true));
});
test('behält die Spielfelder bei State-Updates im DOM', () => {
  const client = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knuddelmuehle', 'app', 'knuddelmuehle-game.js'), 'utf8');
  assert.match(client, /function initializeBoard\(\)/); assert.match(client, /function updatePoint\(point\)/); assert.match(client, /initializeBoard\(\);/); assert.doesNotMatch(client, /board\.textContent\s*=/);
});
