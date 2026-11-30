const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { createElement } = require('../support/client-dom');
test('ändert ein Favorit über einen eigenen Button, ohne das Spiel zu öffnen', () => {
  const sent = [], grid = createElement('section'), context = { document: { createElement }, window: {} };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../src/client/app/game-catalog-cards.js'), 'utf8'), context);
  context.window.HogGameCatalogCards.addGame(grid, { id: 'knuddelminen', title: 'Knuddelminen', image: 'mines.png' }, (...args) => sent.push(args), () => {}, true);
  const favourite = grid.querySelector('.game-favourite');
  assert.equal(favourite.getAttribute('aria-pressed'), 'true');
  assert.match(favourite.getAttribute('aria-label'), /aus Favoriten entfernen/);
  favourite.dispatch('click');
  assert.equal(sent.length, 1); assert.equal(sent[0][0], 'hog:toggle-favourite'); assert.equal(sent[0][1].gameId, 'knuddelminen');
  grid.querySelector('.game-open').dispatch('click');
  assert.equal(sent[1][0], 'hog:open-game');
});
