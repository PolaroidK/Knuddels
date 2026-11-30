const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.resolve(__dirname, '../../src/backend/core/HogNamespace.js'), 'utf8');

function load() {
  const files = [];
  const context = { HOG_ASSET_REVISION: 'test', HOG_ASSET_REVISIONS: { default: 'test', games: {} }, HTMLFile: function (asset, data) { files.push({ asset, data }); } };
  vm.runInNewContext(source, context, { filename: 'HogNamespace.js' });
  return { core: context.HOG.core, files };
}

test('prüft sämtliche HTMLFile-Seitendaten vor dem Plattformaufruf gegen die harte 9.500-Zeichen-Grenze', () => {
  const value = load();
  value.core.htmlFile('menu.html', { value: 'x'.repeat(9400) });
  assert.equal(value.files.length, 1);
  assert.throws(() => value.core.htmlFile('menu.html', { value: 'x'.repeat(9500) }), /max\. 9500/);
  assert.equal(value.files.length, 1);
});

test('meldet nicht serialisierbare Seitendaten klar vor HTMLFile', () => {
  const value = load(), cyclic = {};
  cyclic.self = cyclic;
  assert.throws(() => value.core.htmlFile('menu.html', cyclic), /können nicht serialisiert werden/);
  assert.equal(value.files.length, 0);
});

test('übergibt bei optionalen Lobbyfeldern genau die zuvor geprüften JSON-Seitendaten', () => {
  const value = load(), page = { lobby: { title: 'Knuddelpfade', image: undefined, ruleVariants: undefined, options: [{ label: 'Modus', default: 'Computer' }] } };
  value.core.htmlFile('lobby.html', page);
  const passed = value.files[0].data;
  assert.equal('image' in passed.lobby, false);
  assert.equal('ruleVariants' in passed.lobby, false);
  assert.equal(passed.lobby.options[0].default, 'Computer');
  assert.equal(passed.assetRevision, 'test');
  assert.equal('image' in page.lobby, true, 'Die Spielkonfiguration bleibt erhalten');
});
