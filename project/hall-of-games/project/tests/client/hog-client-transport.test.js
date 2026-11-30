const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function transport(client) {
  const root = path.resolve(__dirname, '..', '..', 'src', 'client', 'app');
  const style = {}, document = { getElementById: () => null, createElement: () => ({ style }), head: { appendChild() {} }, documentElement: { style: { setProperty() {} }, classList: { add() {} } } };
  const context = { window: { Client: client }, Client: client, document, JSON };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'channel-theme.js'), 'utf8'), context, { filename: 'channel-theme.js' });
  return context.window.HogClientTransport;
}

test('zentralisiert Versand, Größenlimit und Eventempfang für Spieltransporte', () => {
  const sent = [], listeners = {}, client = { sendEvent: (type, data) => sent.push({ type, data }), addEventListener: (type, callback) => { listeners[type] = callback; } }, wire = transport(client).scope('hog:test'), received = [];
  assert.equal(wire.send('move', { column: 3 }), true);
  assert.deepEqual(sent, [{ type: 'hog:test:move', data: { column: 3 } }]);
  assert.equal(wire.send('move', { text: 'x'.repeat(9001) }), false);
  assert.equal(wire.listen('state', (data) => received.push(data)), true);
  listeners['hog:test:state']({ data: { turn: 'you' } });
  assert.deepEqual(received, [{ turn: 'you' }]);
});

test('sendet optionale Kartenaktionen als denselben JSON-Vertrag ohne undefined-Felder', () => {
  const sent = [], wire = transport({ sendEvent: (type, data) => sent.push({ type, data }) }).scope('hog:mau-mau');
  const move = { cardId: 'H-9', suit: undefined };
  assert.equal(wire.send('play', move), true);
  assert.deepEqual(sent[0], { type: 'hog:mau-mau:play', data: { cardId: 'H-9' } });
  assert.equal('suit' in move, true);
});
