const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

test('bietet beim Billard weder Effet-Regler noch Effet-Stoßdaten an', () => {
  const root = path.resolve(__dirname, '..', '..', 'src', 'client');
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'games', 'billiard', 'index.html'), 'utf8'), /spin-control|Effet/);
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'app', 'pool', 'pool-table.js'), 'utf8'), /spinX|spinY|setEnglish/);
});
