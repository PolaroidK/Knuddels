// Stufe 1: Seitendaten und Cache-Kennung jeder HTML-Ansicht über HOG.core.htmlFile (Plattformgrenze 9.500 Zeichen).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function load() {
  const files = [], context = { HOG_ASSET_REVISION: 'r-shell', HOG_ASSET_REVISIONS: { default: 'r-shell', games: { billiard: 'r-pool' } }, HTMLFile: function (asset, data) { files.push({ asset, data }); } };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../src/backend/core/HogNamespace.js'), 'utf8'), context, { filename: 'HogNamespace.js' });
  return { core: context.HOG.core, files };
}

test('prüft Seitendaten vor dem Plattformaufruf gegen 9.500 Zeichen und Serialisierbarkeit', () => {
  const value = load(), cyclic = {}; cyclic.self = cyclic;
  value.core.htmlFile('menu.html', { value: 'x'.repeat(9400) });
  assert.throws(() => value.core.htmlFile('menu.html', { value: 'x'.repeat(9500) }), /max\. 9500/);
  assert.throws(() => value.core.htmlFile('menu.html', cyclic), /können nicht serialisiert werden/);
  assert.equal(value.files.length, 1);
});

test('übergibt die geprüften JSON-Daten mit der Kennung des geöffneten Pakets', () => {
  const value = load(), page = { lobby: { title: 'Knuddelpfade', image: undefined } };
  value.core.htmlFile('games/billiard/index.html', page);
  const [{ asset, data }] = value.files;
  assert.equal(asset, 'games/billiard/index.r-pool.html'); assert.equal(data.assetRevision, 'r-pool');
  assert.equal('image' in data.lobby, false); assert.equal('image' in page.lobby, true);
  assert.equal(value.core.assetPath('menu.html'), 'menu.r-shell.html');
});
