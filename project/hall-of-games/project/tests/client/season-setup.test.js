const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

test('der Saison-Dialog übernimmt das Channel-Theme und sendet die Auswahl', () => {
  const root = path.resolve(__dirname, '..', '..', 'src', 'client');
  const html = fs.readFileSync(path.join(root, 'season-setup.html'), 'utf8');
  const script = fs.readFileSync(path.join(root, 'app', 'season-setup.js'), 'utf8');
  assert.match(html, /app\/channel-theme\.js/); assert.match(html, /id="season-games"/); assert.match(script, /HogClientTransport\.send\('hog:season:start'/); assert.match(script, /name: byId\('season-name'\)\.value/);
});
