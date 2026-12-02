// Stufe 1: gemeinsamer Clientzustand – Transport, Wiederaufnahme (hog-state-sync), Ereigniswiedergabe und Channel-Keepalive.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createClock } = require('../../../../tools/testing/clock.cjs');

const src = path.resolve(__dirname, '../../src');
const run = (file, context) => vm.runInNewContext(fs.readFileSync(path.join(src, file), 'utf8'), context, { filename: file });
const stubDocument = () => ({ hidden: false, getElementById: () => null, createElement: () => ({ style: {} }), head: { appendChild() {} },
  documentElement: { style: { setProperty() {} }, classList: { add() {} } }, addEventListener() {} });

test('der Spieltransport sendet nur JSON-Werte unter der Größengrenze und verteilt empfangene Ereignisse', () => {
  const sent = [], listeners = {}, received = [];
  const client = { sendEvent: (type, data) => sent.push({ type, data }), addEventListener: (type, callback) => { listeners[type] = callback; } };
  const context = { window: { Client: client }, Client: client, document: stubDocument(), JSON };
  run('client/app/channel-theme.js', context);
  const wire = context.window.HogClientTransport.scope('hog:test');
  assert.equal(wire.send('play', { cardId: 'H-9', suit: undefined }), true);
  assert.equal(wire.send('move', { text: 'x'.repeat(9001) }), false);
  assert.equal(JSON.stringify(sent), JSON.stringify([{ type: 'hog:test:play', data: { cardId: 'H-9' } }]));
  assert.equal(wire.listen('state', data => received.push(data)), true);
  listeners['hog:test:state']({ data: { turn: 'you' } });
  assert.equal(JSON.stringify(received), '[{"turn":"you"}]');
});

function stateSync() {
  const sent = [], listeners = {}, events = {}, timers = new Map(), received = [];
  let serial = 0, fail = false;
  const client = { sendEvent(type, data) { if (fail) throw new Error('Verbindung unterbrochen'); sent.push({ type, data }); },
    addEventListener(type, callback) { listeners[type] = callback; }, addConnectionTypeChangeListener() {} };
  const document = { ...stubDocument(), addEventListener(type, work) { events[type] = work; } };
  const window = { Client: client, setTimeout(work) { timers.set(++serial, work); return serial; }, clearTimeout(id) { timers.delete(id); }, addEventListener(type, work) { events[type] = work; } };
  const context = { window, Client: client, document, JSON };
  ['client/app/channel-theme.js', 'client/app/hog-state-sync.js'].forEach(file => run(file, context));
  const wire = window.HogClientTransport.scope('hog:test'); wire.listen('state', data => received.push(data)); wire.listen('error', () => {});
  const next = () => { const [id, work] = timers.entries().next().value; timers.delete(id); work(); };
  return { sent, received, events, timers, document, wire, next, fail(value) { fail = value; }, state(data) { listeners['hog:test:state']({ data }); } };
}

test('die Wiederaufnahme holt einen fehlenden Stand ab, ohne einen Spielzug erneut zu senden', () => {
  const f = stateSync(); f.wire.send('connect'); f.state({ id: 'g1', phase: 'active', turn: 'opponent' });
  f.next(); assert.equal(f.sent.at(-1).type, 'hog:state-sync');
  f.state({ id: 'g1', phase: 'active', turn: 'you', _hogSync: { revision: '1-2', recovery: true } });
  assert.equal(f.received.at(-1).turn, 'you'); assert.equal(f.received.at(-1)._hogSync, undefined);
  f.state({ id: 'g1', phase: 'active', turn: 'you', restore: true, _hogSync: { revision: '1-2', recovery: true } });
  assert.equal(f.received.length, 2, 'Eine unveränderte Prüfantwort erhält die angefangene Auswahl.');
  assert.equal(f.sent.filter(entry => entry.type === 'hog:test:connect').length, 1);
});

test('eine verlorene Aktion löst die Eingabesperre über einen erzwungenen Abgleich, Versandfehler werden abgefangen', () => {
  const f = stateSync(), state = { id: 'g1', phase: 'active', turn: 'you' };
  f.wire.send('connect'); f.state(state); f.wire.send('move', { point: 2 }); f.next();
  assert.equal(f.sent.at(-1).data.force, true);
  f.state({ ...state, _hogSync: { revision: '1-1', recovery: true, force: true } });
  assert.equal(f.received.length, 2); assert.equal(f.sent.filter(entry => entry.type === 'hog:test:move').length, 1);
  f.fail(true); assert.equal(f.wire.send('move', { point: 3 }), false); assert.doesNotThrow(f.next);
  f.fail(false); f.events.online(); f.next(); assert.equal(f.sent.at(-1).type, 'hog:state-sync');
});

test('verspätete ältere Prüfantworten werden verworfen und nach dem Endstand endet die Prüfung', () => {
  const f = stateSync(); f.wire.send('connect'); f.state({ phase: 'active', turn: 'you', _hogSync: { revision: '1-3' } });
  f.state({ phase: 'active', turn: 'opponent', _hogSync: { revision: '1-2', recovery: true } });
  assert.equal(f.received.length, 1);
  f.state({ phase: 'finished', winner: 'you', _hogSync: { revision: '1-4', recovery: true } });
  assert.equal(f.timers.size, 0); f.events.online(); assert.equal(f.timers.size, 0);
});

function playback() {
  const context = { window: {} }, frames = [], renders = [], errors = [];
  run('client/app/hog-event-playback.js', context);
  const player = context.window.HogEventPlayback.create({ render(state, locked) { renders.push({ sequence: state.eventSeq, locked }); },
    apply(state, event) { state.eventSeq = event.seq; }, animate(state, event, done) { frames.push({ event, done }); },
    accepts: state => state.phase !== 'finished', error: text => errors.push(text) });
  const state = (sequence, floor = 1) => ({ id: 'match-1', phase: 'roll', eventSeq: sequence, events: Array.from({ length: Math.max(0, sequence - floor + 1) }, (_, i) => ({ seq: floor + i })) });
  player.receive(state(0));
  return { player, frames, renders, errors, state };
}

test('die Ereigniswiedergabe sperrt ausstehende Anfragen und gibt nach Ablehnung oder Versandfehler genau einen Versuch frei', () => {
  const f = playback(); let sends = 0;
  assert.equal(f.player.request(() => { sends++; }), true); assert.equal(f.player.request(() => { sends++; }), false);
  f.player.error({ message: 'Abgelehnt' }); assert.equal(f.player.request(() => { sends++; }), true);
  assert.equal(sends, 2); assert.deepEqual(f.errors, ['Abgelehnt']);
  const g = playback(); assert.equal(g.player.request(() => false), false); assert.equal(g.player.locked(), false); assert.equal(g.errors.length, 1);
});

test('Ereignisse laufen geordnet genau einmal; bei einer Journallücke gilt nach der laufenden Bewegung der neueste Stand', () => {
  const f = playback(); f.player.receive(f.state(3)); f.player.receive(f.state(3)); f.player.receive({ ...f.state(3), restore: true });
  const played = [];
  while (f.frames.length) { const frame = f.frames.shift(); played.push(frame.event.seq); frame.done(); }
  assert.deepEqual(played, [1, 2, 3]); assert.equal(f.player.locked(), false);
  const g = playback(); g.player.receive(g.state(2)); const first = g.frames.shift();
  g.player.receive(g.state(20, 15)); g.player.receive(g.state(23, 18)); assert.equal(g.player.locked(), true);
  first.done(); assert.equal(g.frames.length, 0); assert.equal(g.renders.at(-1).sequence, 23); assert.equal(g.player.locked(), false);
  assert.equal(g.player.receive(g.state(4)), false); assert.equal(g.renders.at(-1).sequence, 23);
});

// Channel-Keepalive des gemeinsamen Spielekopfs mit echtem Header und Eventrouter im Backend.
function keepalive({ automatic = true } = {}) {
  const clock = createClock({ now: 100000 }), events = {}, listeners = {}, requests = [], replies = [], commands = [];
  let present = true;
  const content = { getHTMLFile: () => ({ getAssetPath: () => 'games-hub.r-test.html' }) };
  const session = (value = content, timestamp = 1, mode = 'Headerbar') => ({ getAppContent: () => value, getOpenTimestamp: () => new Date(timestamp), getAppViewMode: () => mode,
    sendEvent(type, data) { replies.push({ type, data }); (listeners[type] || []).forEach(fn => fn(data)); } });
  const original = session(), user = { isOnlineInChannel: () => present, getAppContentSession: () => original };
  const backend = { HOG: { core: { assetPath: () => 'games-hub.r-test.html' }, ui: {} }, AppViewMode: { Headerbar: 'Headerbar' } };
  ['core/HogSessionPublisher.js', 'ui/HogGamesHeader.js', 'core/HogEventRouter.js'].forEach(file => run('backend/' + file, backend));
  const header = backend.HOG.ui.createGamesHeader({}, {});
  const route = backend.HOG.core.createEventRouter({ header, registry: { onEventReceived() { throw new Error('Kein Spielereignis'); } } });
  const transport = { listen(type, fn) { (listeners[type] ||= []).push(fn); return true; },
    send(type, data) { requests.push({ type, data }); if (automatic) route(user, type, data, original); return true; } };
  const client = { executeSlashCommand: command => commands.push({ command, time: clock.now() }) };
  const window = { Client: client, HogClientTransport: transport, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout, addEventListener(type, fn) { (events[type] ||= []).push(fn); } };
  run('client/app/hog-channel-keepalive.js', { window, Client: client, HogClientTransport: transport, Date: clock.Date });
  return { clock, header, user, original, content, session, requests, replies, commands, setPresent(value) { present = value; },
    reply(data) { (listeners['hog:channel:presence'] || []).forEach(fn => fn(data)); } };
}

test('der Spielekopf bestätigt die Anwesenheit jede Minute mit /confirm und hört nach Verlassen des Channels auf', () => {
  const f = keepalive();
  for (let minute = 0; minute < 3; minute++) f.clock.advance(60000);
  assert.equal(f.commands.length, 4); assert.ok(f.commands.every(call => call.command === '/confirm'));
  assert.ok(f.commands.slice(1).every((call, index) => call.time - f.commands[index].time === 60000));
  assert.ok(f.requests.every(event => event.type === 'hog:channel:keepalive' && JSON.stringify(event.data).length < 256));
  f.setPresent(false); f.clock.advance(60000); f.clock.advance(60000);
  assert.equal(f.commands.length, 4); assert.equal(f.clock.pending(), 0);
});

test('der Server weist Keepalive aus fremden Popups und ungültige Anfragen ab', () => {
  const f = keepalive(), popup = f.session(f.content, 1, 'Popup');
  f.header.keepAlive(f.user, popup, { requestId: 'header-2' });
  assert.equal(f.replies.at(-1).data.present, false);
  const count = f.replies.length;
  for (const data of [null, {}, { requestId: 1 }, { requestId: 'x'.repeat(100) }, { requestId: 'header-1\n' }]) assert.equal(f.header.keepAlive(f.user, f.original, data), false);
  assert.equal(f.replies.length, count);
});

test('unbestätigte, doppelte und veraltete Antworten lösen keinen /confirm-Befehl aus', () => {
  const f = keepalive({ automatic: false });
  f.reply({ requestId: 'fremd', present: true }); assert.equal(f.commands.length, 0);
  f.reply({ requestId: 'header-1', present: true }); f.reply({ requestId: 'header-1', present: true }); assert.equal(f.commands.length, 1);
  f.clock.advance(60000); f.clock.advance(15001); f.reply({ requestId: 'header-2', present: true }); assert.equal(f.commands.length, 1);
  f.reply({ requestId: 'header-3', present: 'true' }); assert.equal(f.commands.length, 1);
});
