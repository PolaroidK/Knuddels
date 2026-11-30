const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('liefert Knuddelzehn als eigenes Risikospiel mit Würfelinteraktion aus', () => {
  const root = path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knuddelzehn');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const game = fs.readFileSync(path.join(root, 'app', 'knuddelzehn-game.js'), 'utf8');
  const renderer = fs.readFileSync(path.join(root, 'app', 'knuddelzehn-renderer.js'), 'utf8');
  const interactions = fs.readFileSync(path.join(root, 'app', 'knuddelzehn-interactions.js'), 'utf8');
  const transport = fs.readFileSync(path.join(root, 'app', 'knuddelzehn-transport.js'), 'utf8');
  const style = ['knuddelzehn.css', 'knuddelzehn-table.css', 'knuddelzehn-responsive.css'].map((file) => fs.readFileSync(path.join(root, 'styles', file), 'utf8')).join('\n');
  const events = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'games', 'knuddelzehn', 'ui', 'HogKnuddelzehnEvents.js'), 'utf8');
  const nicklistIcon = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'assets', 'nicklist', 'knuddelzehn.png'));
  assert.match(html, /channel-theme\.js/); assert.match(html, /hog-dice-roll\.js/); assert.match(html, /data-game-help="knuddelzehn"/);
  assert.match(html, /Würfel sichern/); assert.match(html, /Punkte in die Bank/); assert.match(game, /HogKnuddelzehnRenderer/);
  assert.match(transport, /HogClientTransport\.scope\('hog:knuddelzehn'\)/); assert.match(transport, /wire\.send\('risk'/);
  assert.doesNotMatch(style, /pips|hog-classic-3d-white/); assert.match(style, /animation:none!important/);
  assert.match(html, /id="secured-dice"/); assert.match(html, /hog-resign-confirmation\.js/);
  assert.match(interactions, /function scoringIndexes\(values\)/); assert.match(interactions, /HogResignConfirmation\.attach/);
  assert.match(interactions, /function points\(values\)/); assert.match(interactions, /1500/); assert.match(interactions, /750/);
  assert.match(renderer, /HogPlayerDiceColours\.activate\(next\.turnColour\)/); assert.match(game, /HogDiceRoll\.show/); assert.match(renderer, /function updateSelection\(indexes\)/);
  assert.match(style, /--channel-ground/); assert.doesNotMatch(style, /#[0-9a-f]{3,8}\b/i);
  assert.match(events, /HOG\.core\.computerTurns\.thinkDelay\(\)/);
  assert.equal(nicklistIcon.readUInt32BE(16), 64); assert.equal(nicklistIcon.readUInt32BE(20), 64);
});

test('zeigt nur regelkonforme Punktewürfel als wertend und berechnet jede Auswahl nach den Spielregeln', () => {
  const root = path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knuddelzehn', 'app', 'knuddelzehn-interactions.js');
  const context = { window: {}, document: {} };
  vm.runInNewContext(fs.readFileSync(root, 'utf8'), context, { filename: 'knuddelzehn-interactions.js' });
  const rules = context.window.HogKnuddelzehnInteractions;
  assert.equal(rules.points([1]), 100); assert.equal(rules.points([5]), 50);
  assert.equal(rules.points([1, 1, 1]), 1000); assert.equal(rules.points([6, 6, 6]), 600);
  assert.equal(rules.points([2, 2, 2, 2]), 400); assert.equal(rules.points([1, 2, 3, 4, 5, 6]), 1500);
  assert.equal(rules.points([2, 2, 3, 3, 4, 4]), 750); assert.equal(rules.points([1, 2]), 0);
  assert.deepEqual(Array.from(rules.scoringIndexes([1, 1, 1, 4, 2, 3])), [0, 1, 2]);
});
