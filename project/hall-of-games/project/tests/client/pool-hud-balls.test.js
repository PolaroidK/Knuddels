const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

test('zeigt im Spielkopf nummerierte Restkugeln', () => {
  const root = path.resolve(__dirname, '..', '..', 'src', 'client');
  const hud = fs.readFileSync(path.join(root, 'app', 'pool', 'game-hud.js'), 'utf8');
  const styles = fs.readFileSync(path.join(root, 'styles', 'pool', 'game-hud.css'), 'utf8');
  assert.match(hud, /document\.createElement\('img'\)/);
  assert.match(hud, /id === 'cue'/);
  assert.match(hud, /next\.yourBalls/);
  assert.match(styles, /\.hud-ball\{display:block/);
});
