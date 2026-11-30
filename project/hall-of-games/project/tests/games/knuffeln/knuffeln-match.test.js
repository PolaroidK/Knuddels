const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function create(values) {
  const context = { HOG: { game: {}, core: {} }, Date, Math: Object.create(Math) }, backend = path.resolve(__dirname, '..', '..', '..', 'src', 'backend'); let index = 0;
  context.Math.random = () => values[index++ % values.length];
  const root = path.resolve(backend, 'games', 'knuffeln', 'domain');
  ['HogPlayerColours.js', 'HogDice.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(backend, 'core', file), 'utf8'), context, { filename: file }));
  ['KnuffelnRules.js', 'KnuffelnMatch.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file }));
  return context.HOG.game.createKnuffelnMatch(context.Math.random);
}

test('bewertet die klassischen Würfelkombinationen regelkonform', () => {
  const match = create([0]); const rules = { full: [2, 2, 2, 5, 5], small: [1, 2, 3, 4, 6], large: [2, 3, 4, 5, 6], knuffeln: [6, 6, 6, 6, 6] };
  const game = match.start([{ id: 1, nick: 'Alex' }, { id: 2, nick: 'Sam' }]).game;
  game.dice = rules.full; game.rolls = 1; match.score(1, 'full-house'); assert.equal(game.players[0].card['full-house'], 25);
  game.turn = '1'; game.turnIndex = 0; game.dice = rules.small; game.rolls = 1; match.score(1, 'small-straight'); assert.equal(game.players[0].card['small-straight'], 30);
  game.turn = '1'; game.turnIndex = 0; game.dice = rules.large; game.rolls = 1; match.score(1, 'large-straight'); assert.equal(game.players[0].card['large-straight'], 40);
  game.turn = '1'; game.turnIndex = 0; game.dice = rules.knuffeln; game.rolls = 1; match.score(1, 'knuffeln'); assert.equal(game.players[0].card.knuffeln, 50);
});

test('vergibt den Oberteil-Bonus ab 63 Punkten', () => {
  const match = create([0]), game = match.start([{ id: 1, nick: 'Alex' }, { id: 2, nick: 'Sam' }]).game;
  Object.assign(game.players[0].card, { ones: 3, twos: 6, threes: 9, fours: 12, fives: 15, sixes: 18 });
  assert.deepEqual(match.snapshot(game, 1).result, { upper: 63, bonus: 35, total: 98 });
});

test('erhält gehaltene Würfel, begrenzt die Runde auf drei Würfe und schützt Wertungen', () => {
  const match = create([0, .2, .4, .6, .8, .99]), game = match.start([{ id: 1, nick: 'Alex' }, { id: 2, nick: 'Sam' }]).game;
  match.roll(1, []); assert.deepEqual(game.dice, [1, 2, 3, 4, 5]); match.roll(1, [0, 2]); assert.equal(game.dice[0], 1); assert.equal(game.dice[2], 3);
  match.roll(1, [0]); assert.match(match.roll(1, []).error, /dreimal/); assert.match(match.score(1, 'unknown').error, /nicht verfügbar/);
});

test('wechselt zwischen zwei bis vier Spielern und liefert nur nötige Clientdaten', () => {
  const match = create([.5]), game = match.start([{ id: 1, nick: 'Alex' }, { id: 2, nick: 'Sam' }, { id: 3, nick: 'Kim' }]).game; match.roll(1, []); match.roll(1, [0, 2]); const snapshot = match.snapshot(game, 1);
  assert.equal(snapshot.dice.length, 5); assert.equal(match.snapshot(game, 2).dice.length, 5); assert.deepEqual(Array.from(match.snapshot(game, 2).held), [0, 2]); assert.equal(snapshot.categories.length, 13); assert.ok(JSON.stringify(snapshot).length < 9000);
  assert.equal(snapshot.players.length, 3); assert.equal(snapshot.turnId, '1'); match.score(1, 'chance'); assert.equal(match.snapshot(game, 2).turn, 'you'); assert.equal(match.snapshot(game, 2).turnId, '2'); assert.match(match.roll(1, []).error, /nicht am Zug/);
  assert.deepEqual(Array.from(snapshot.categories, function (category) { return category.label; }), ['Einser', 'Zweier', 'Dreier', 'Vierer', 'Fünfer', 'Sechser', 'Dreier Pasch', 'Vierer Pasch', 'Full House', 'Kleine Straße', 'Große Straße', 'Knuffel', 'Chance']);
  const html = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knuffeln', 'index.html'), 'utf8');
  assert.match(html, /src="\.\.\/\.\.\/app\/channel-theme\.js"/); assert.match(html, /id="scorecards"/); assert.match(html, /app\/knuffeln-scorecards\.js/); assert.match(html, /styles\/knuffeln-scorecards\.css/);
  const view = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knuffeln', 'app', 'knuffeln-game.js'), 'utf8');
  const style = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knuffeln', 'styles', 'knuffeln.css'), 'utf8');
  const diceStyle = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'styles', 'hog-dice-result.css'), 'utf8');
  const scorecardStyle = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knuffeln', 'styles', 'knuffeln-scorecard.css'), 'utf8');
  const scorecards = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knuffeln', 'app', 'knuffeln-scorecards.js'), 'utf8');
  const scorecardsStyle = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knuffeln', 'styles', 'knuffeln-scorecards.css'), 'utf8');
  assert.match(view, /HogKnuffelnScorecards\.render/); assert.match(view, /function animatedFaces\(faces\)/); assert.match(view, /rolling && !isHeld/); assert.match(view, /scorecardsReady/); assert.match(view, /finish-title'\)\.textContent = finishText/); assert.doesNotMatch(view, /HogVictory\.playForLeader/); assert.match(scorecards, /score-value-spacer/); assert.match(scorecards, /Gesamtpunkte oben/); assert.doesNotMatch(scorecards, /Gewinner mit/); assert.match(scorecards, /left\.id === state\.player\.id/);
  assert.match(style, /height:calc\(var\(--hog-view-height\) - 40px\)/); assert.doesNotMatch(style, /100vh/); assert.match(style, /knuffeln-card\.jpg/);
  const scorecardAsset = path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'assets', 'scorecards', 'knuffeln-scorecard-printed-v1.png');
  assert.match(html, /styles\/hog-dice-result\.css/); assert.match(html, /knuffeln-scorecard-printed-v1\.png/); assert.doesNotMatch(html, /companion/); assert.match(html, /id="scorecards"[^>]*hidden/); assert.doesNotMatch(diceStyle, /pips|hog-classic-3d-white/); assert.match(scorecardStyle, /knuffeln-scorecard-printed-v1\.png/); assert.match(scorecardStyle, /score-value-spacer/);
  assert.match(scorecardsStyle, /aspect-ratio:\s*841\s*\/\s*1870/); assert.match(scorecardsStyle, /grid-template-rows:\s*14\.1% 32\.7% 6\.7% 34\.5% 12%/);
  assert.match(scorecardsStyle, /@media\(max-width:720px\)/); assert.match(scorecardsStyle, /grid-template-rows:38px 148px minmax\(0,1fr\) 52px/); assert.match(scorecardsStyle, /min-height:44px/); assert.match(scorecardsStyle, /overflow-y:auto/); assert.match(scorecardsStyle, /position:sticky;top:0/); assert.match(scorecardsStyle, /scorecards \.scorecard\.selected/); assert.match(scorecardsStyle, /touch-action:pan-y/);
  assert.doesNotMatch(scorecards, /mountControls|controls\.finish|scorecard-actions/); assert.doesNotMatch(scorecardsStyle, /min-height:\s*590px/); assert.ok(fs.statSync(scorecardAsset).size > 100000);
});
