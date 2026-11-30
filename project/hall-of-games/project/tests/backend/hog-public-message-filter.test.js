const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function load() {
  const context = { HOG: { core: {} } };
  const source = path.resolve(__dirname, '..', '..', 'src', 'backend', 'core', 'HogPublicMessageFilter.js');
  vm.runInNewContext(fs.readFileSync(source, 'utf8'), context, { filename: 'HogPublicMessageFilter.js' });
  return context.HOG.core.createPublicMessageFilter();
}

function message(nick) { return { getAuthor: () => ({ getNick: () => nick }) }; }

test('verschluckt nur öffentliche Nachrichten des Knuddels-Systemnutzers James', () => {
  const filter = load();
  assert.equal(filter.mayShow(message('James')), false);
  assert.equal(filter.mayShow(message('HallOfGamesAppBot')), true);
  assert.equal(filter.mayShow(message('Polaroid')), true);
});

test('lässt unvollständige Nachrichten sicher sichtbar', () => {
  const filter = load();
  assert.equal(filter.mayShow(null), true);
  assert.equal(filter.mayShow({}), true);
});

test('bindet die Sperre an normale und Aktionsnachrichten', () => {
  const application = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'backend', 'core', 'HogApplicationComposition.js'), 'utf8');
  assert.match(application, /app\.mayShowPublicMessage = publicMessages\.mayShow/);
  assert.match(application, /app\.mayShowPublicActionMessage = publicMessages\.mayShow/);
});
