const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const client = path.resolve(__dirname, '../../src/client');
function deck() { const window = {}; vm.runInNewContext(fs.readFileSync(path.join(client, 'app/hog-french-cards.js'), 'utf8'), {window}); return window.HogFrenchCards; }
test('alle 52 logischen Karten verweisen auf vorhandene Bilder und erhalten ihre IDs', () => {
  const cards = deck(), images = new Set();
  for (const suit of ['H','D','S','C']) {
    for (const rank of ['2','3','4','5','6','7','8','9','10','J','Q','K','A']) {
      const entry = {suit,rank}, before = JSON.stringify(entry), file = cards.imagePath(entry);
      const assetFile = path.join(client,'games/knack',file);
      assert.ok(fs.existsSync(assetFile), file);
      const image = fs.readFileSync(assetFile);
      assert.ok(Math.abs(image.readUInt32BE(16) / image.readUInt32BE(20) - 5/7) < .002, file);
      assert.equal(JSON.stringify(entry), before); images.add(file);
      if (rank === '10') assert.match(file, /10-corrected-v2/);
      if (['J','Q','K'].includes(rank)) assert.match(file, /court-v2/);
    }
  }
  assert.equal(images.size,52);
  assert.equal(cards.label({suit:'S',rank:'J'}),'Bube Pik');
  assert.equal(cards.label({suit:'H',rank:'Q'}),'Dame Herz');
  assert.equal(cards.label({suit:'C',rank:'K'}),'König Kreuz');
});
test('Knack und Mau-Mau verwenden dieselbe Familie und deklarieren sie im Paketvertrag', () => {
  const packages = require('../../config/game-packages.js');
  for (const game of ['knack','mau-mau']) {
    const html = fs.readFileSync(path.join(client,`games/${game}/index.html`),'utf8');
    const renderer = fs.readFileSync(path.join(client,`games/${game}/app/${game}-cards.js`),'utf8');
    assert.ok(html.indexOf('app/hog-french-cards.js') < html.indexOf(`app/${game}-cards.js`));
    assert.match(renderer,/HogFrenchCards.imagePath/);
    assert.ok(packages[game].clientDependencies.includes('app/hog-french-cards.js'));
  }
});
