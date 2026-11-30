const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
test('zählt Partien unabhängig vom ausgeschiedenen Gastgeber und schützt neue Zuordnungen', () => {
  const context = { HOG: { core: {} } };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../src/backend/core/HogPlayerMatchIndex.js'), 'utf8'), context);
  const old = { id: 'old', phase: 'active', players: [{ id: '1', resigned: true }, { id: '2' }] }, index = { 1: old, 2: old };
  const ownership = context.HOG.core.createPlayerMatchIndex(index, 'resigned');
  assert.equal(ownership.count(), 1); assert.equal(ownership.release(2), false); assert.equal(ownership.release(1), true);
  assert.equal(ownership.count(), 1);
  const fresh = { id: 'new', phase: 'active', players: [{ id: '1' }, { id: '3' }] }; index[1] = fresh; index[3] = fresh;
  assert.equal(ownership.count(), 2); ownership.remove(old);
  assert.equal(ownership.get(1), fresh); assert.equal(ownership.get(2), null); assert.equal(ownership.count(), 1);
});
