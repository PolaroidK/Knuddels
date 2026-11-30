const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function setup() {
  const sent = [], listeners = {}, events = {}, timers = new Map(), received = [];
  let serial = 0, fail = false, connectionChanged;
  const client = { sendEvent(type, data) { if (fail) throw new Error('Verbindung unterbrochen'); sent.push({ type, data }); }, addEventListener(type, callback) { listeners[type] = callback; }, addConnectionTypeChangeListener(callback) { connectionChanged = callback; } };
  const document = { hidden: false, getElementById: () => null, createElement: () => ({}), head: { appendChild() {} }, documentElement: { style: { setProperty() {} }, classList: { add() {} } }, addEventListener(type, work) { events[type] = work; } };
  const window = { Client: client, setTimeout(work, delay) { timers.set(++serial, { work, delay }); return serial; }, clearTimeout(id) { timers.delete(id); }, addEventListener(type, work) { events[type] = work; } };
  const context = { window, Client: client, document, JSON };
  for (const file of ['channel-theme.js', 'hog-state-sync.js']) vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../src/client/app', file), 'utf8'), context);
  const wire = window.HogClientTransport.scope('hog:test'); wire.listen('state', data => received.push(data)); wire.listen('error', () => {});
  function run() { const [id, timer] = timers.entries().next().value; timers.delete(id); timer.work(); }
  return { sent, received, events, timers, document, wire, run, connection: () => connectionChanged(), fail(value) { fail = value; }, state(data) { listeners['hog:test:state']({ data }); } };
}

test('holt einen fehlenden Spielstand ab, ohne einen Spielzug erneut zu senden', () => {
  const value = setup(); value.wire.send('connect'); value.state({ id: 'g1', phase: 'active', turn: 'opponent' });
  value.run();
  assert.equal(value.sent.at(-1).type, 'hog:state-sync');
  value.state({ id: 'g1', phase: 'active', turn: 'you', _hogSync: { revision: '1-2', recovery: true } });
  assert.equal(value.received.at(-1).turn, 'you'); assert.equal(value.received.at(-1)._hogSync, undefined);
  value.run(); assert.equal(value.sent.at(-1).data.revision, '1-2');
  assert.equal(value.sent.filter(entry => entry.type === 'hog:test:connect').length, 1);
});

test('erhält eine angefangene Auswahl bei einer unveränderten Prüfantwort', () => {
  const value = setup(); value.wire.send('connect'); value.state({ id: 'g1', phase: 'active', notice: 'Dein Zug', legal: [1, 2] });
  value.state({ id: 'g1', phase: 'active', notice: 'Partie verbunden', legal: [1, 2], restore: true, _hogSync: { revision: '1-1', recovery: true } });
  assert.equal(value.received.length, 1);
});

test('löst eine lokale Eingabesperre auch nach einer verlorenen ausgehenden Aktion', () => {
  const value = setup(), state = { id: 'g1', phase: 'active', turn: 'you' };
  value.wire.send('connect'); value.state(state); value.wire.send('move', { point: 2 }); value.run();
  assert.equal(value.sent.at(-1).data.force, true);
  value.state({ ...state, _hogSync: { revision: '1-1', recovery: true, force: true } });
  assert.equal(value.received.length, 2);
  assert.equal(value.sent.filter(entry => entry.type === 'hog:test:move').length, 1);
});

test('fängt einen Versandabbruch ab und prüft nach Netz- und Sichtbarkeitswechsel erneut', () => {
  const value = setup(); value.wire.send('connect'); value.fail(true);
  assert.equal(value.wire.send('move', { point: 2 }), false); assert.doesNotThrow(value.run);
  value.fail(false); value.document.hidden = true; const before = value.sent.length; value.run(); assert.equal(value.sent.length, before);
  value.document.hidden = false;
  for (const resume of [value.events.visibilitychange, value.events.online, value.events.pageshow, value.connection]) { resume(); value.run(); assert.equal(value.sent.at(-1).type, 'hog:state-sync'); }
});

test('verwirft verspätete ältere Prüfantworten und beendet Prüfungen nach dem Endstand', () => {
  const value = setup(); value.wire.send('connect'); value.state({ phase: 'active', turn: 'you', _hogSync: { revision: '1-3' } });
  value.state({ phase: 'active', turn: 'opponent', _hogSync: { revision: '1-2', recovery: true } });
  assert.equal(value.received.length, 1);
  value.state({ phase: 'finished', winner: 'you', _hogSync: { revision: '1-4', recovery: true } });
  assert.equal(value.timers.size, 0); value.events.online(); assert.equal(value.timers.size, 0);
});

test('lädt die Wiederaufnahme nur in den dafür deklarierten Spielpaketen', () => {
  const root = path.resolve(__dirname, '../../src/client/games'), packages = require('../../config/game-packages');
  for (const id of fs.readdirSync(root)) {
    const enabled = (packages[id].clientDependencies || []).includes('app/hog-state-sync.js');
    const html = fs.readFileSync(path.join(root, id, 'index.html'), 'utf8');
    assert.equal(html.includes('../../app/hog-state-sync.js'), enabled, id);
    if (enabled) assert.ok(html.indexOf('channel-theme.js') < html.indexOf('hog-state-sync.js'), id);
  }
});
