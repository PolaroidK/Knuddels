const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
function core() {
  const context = { HOG: { core: {} }, JSON };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../src/backend/core/HogSessionPublisher.js'), 'utf8'), context);
  return context.HOG.core;
}
test('sendet optionale Sitzungsdaten als reine JSON-Werte und hält das gemessene Limit ein', () => {
  const api = core(), received = [], session = { sendEvent: (type, data) => received.push({ type, data }) };
  assert.equal(api.sendSessionEvent(session, 'test', { card: 'H-J', suit: undefined }), true);
  assert.deepEqual(received[0].data, { card: 'H-J' });
  assert.equal(api.sendSessionEvent(session, 'test', { text: 'x'.repeat(9000) }), false);
  assert.equal(received.length, 1);
});
test('bewahrt eine Sitzung beim ersten Zustand mit nicht gesetzter Mau-Fangoption', () => {
  const api = core(), received = [], sessions = { a: { sendEvent(type, data) { assert.equal('caught' in data, false); received.push(data); } } };
  assert.equal(api.publishSessionState([{ id: 'a' }], [sessions], 'hog:mau-mau:state', () => ({ id: 'm1', caught: undefined })), 0);
  assert.equal(received.length, 1); assert.ok(sessions.a);
});
