const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..', 'src', 'client');

test('platziert versenkte Kugeln als horizontale Ablage in der unteren Bedienleiste', () => {
  const tray = fs.readFileSync(path.join(root, 'app', 'pool', 'pool-pocket-tray.js'), 'utf8');
  const styles = fs.readFileSync(path.join(root, 'styles', 'pool', 'pool-controls.css'), 'utf8');
  assert.match(tray, /host\.appendChild\(tray\)/);
  assert.match(styles, /\.pool-pocket-tray\{display:flex;flex-direction:row;[^}]*flex-wrap:nowrap;[^}]*overflow-x:auto/);
  assert.match(styles, /\.pool-action-copy>#pool-pocket-host\{grid-column:1;grid-row:2/);
  assert.match(tray, /host\.hidden = true/);
  assert.match(tray, /host\.hidden = false/);
});
