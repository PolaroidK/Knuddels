const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../../src');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

function setup({ automatic = true } = {}) {
  let now = 100000, serial = 0, present = true, current;
  const timers = new Map(), events = {}, listeners = {}, requests = [], replies = [], commands = [];
  const content = { getHTMLFile: () => ({ getAssetPath: () => 'games-hub.r-test.html' }) };
  function session(value = content, timestamp = 1, mode = 'Headerbar') {
    return { getAppContent: () => value, getOpenTimestamp: () => new Date(timestamp), getAppViewMode: () => mode,
      sendEvent(type, data) { replies.push({ type, data }); (listeners[type] || []).forEach(fn => fn(data)); } };
  }
  const original = session(); current = original;
  const user = { isOnlineInChannel: () => present, getAppContentSession: () => current };
  const backend = { HOG: { core: { assetPath: () => 'games-hub.r-test.html' }, ui: {} }, AppViewMode: { Headerbar: 'Headerbar' } };
  for (const file of ['core/HogSessionPublisher.js', 'ui/HogGamesHeader.js', 'core/HogEventRouter.js']) {
    vm.runInNewContext(read('backend/' + file), backend);
  }
  const header = backend.HOG.ui.createGamesHeader({}, {});
  const route = backend.HOG.core.createEventRouter({ header, registry: { onEventReceived() { throw new Error('Kein Spielereignis'); } } });
  const transport = {
    listen(type, fn) { (listeners[type] ||= []).push(fn); return true; },
    send(type, data) { requests.push({ type, data }); if (automatic) route(user, type, data, original); return true; }
  };
  const client = { executeSlashCommand: command => commands.push({ command, time: now }) };
  const window = { Client: client, HogClientTransport: transport,
    setTimeout(fn, delay) { assert.ok(delay > 0 && delay <= 60000); timers.set(++serial, { fn, at: now + delay }); return serial; },
    clearTimeout(id) { timers.delete(id); },
    addEventListener(type, fn) { (events[type] ||= []).push(fn); }
  };
  const context = { window, Client: client, HogClientTransport: transport, Date: { now: () => now } };
  const load = () => vm.runInNewContext(read('client/app/hog-channel-keepalive.js'), context);
  load();
  return { window, client, transport, header, user, original, content, session, timers, requests, replies, commands, load,
    tick(delay = 60000) { now += delay; [...timers.entries()].filter(([, timer]) => timer.at <= now).forEach(([id, timer]) => { timers.delete(id); timer.fn(); }); },
    time(delay) { now += delay; },
    event(type) { (events[type] || []).forEach(fn => fn()); },
    reply(data) { (listeners['hog:channel:presence'] || []).forEach(fn => fn(data)); },
    setPresent(value) { present = value; }, setCurrent(value) { current = value; }
  };
}

test('ein Header hält alle Spiele auch ohne Eingaben regelmäßig verbunden', () => {
  const value = setup();
  for (let minute = 0; minute < 10; minute++) value.tick();
  assert.equal(value.commands.length, 11);
  assert.ok(value.commands.every(call => call.command === '/confirm'));
  assert.ok(value.commands.slice(1).every((call, index) => call.time - value.commands[index].time === 60000));
  assert.equal(value.requests.length, value.commands.length);
  assert.ok(value.requests.every(event => event.type === 'hog:channel:keepalive' && JSON.stringify(event.data).length < 256));
  assert.ok(value.replies.every(event => JSON.stringify(event.data).length < 256));
});

test('nach Verlassen des Channels endet der Timer ohne weiteren /confirm-Aufruf', () => {
  const value = setup(); value.setPresent(false); value.tick();
  assert.equal(value.commands.length, 1); assert.equal(value.timers.size, 0);
  value.tick(); assert.equal(value.requests.length, 2);
});

test('wechselnde Antwortzeiten überspringen keinen Minutenaufruf', () => {
  const value = setup({ automatic: false });
  value.time(150); value.reply({ requestId: 'header-1', present: true });
  value.tick(59850); assert.equal(value.requests.length, 1);
  value.tick(150); assert.equal(value.requests.length, 2);
  value.time(10); value.reply({ requestId: 'header-2', present: true });
  assert.equal(value.commands.length, 2);
  value.tick(); value.time(5); value.reply({ requestId: 'header-3', present: true });
  assert.equal(value.commands.length, 3);
});

test('fehlende oder ersetzte Header-Sitzungen erhalten keine Freigabe', () => {
  for (const replacement of [value => null, value => value.session({}, 1), value => value.session(value.content, 2)]) {
    const value = setup(); value.setCurrent(replacement(value)); value.tick();
    assert.equal(value.commands.length, 1); assert.equal(value.timers.size, 0);
  }
  const value = setup(); value.setCurrent(value.session(value.content, 1)); value.tick();
  assert.equal(value.commands.length, 2, 'äquivalente API-Wrapper bleiben derselben Sitzung zugeordnet');
});

test('fremde Popups und ungültige Anfragen werden serverseitig abgewiesen', () => {
  const value = setup(), popup = value.session(value.content, 1, 'Popup');
  value.header.keepAlive(value.user, popup, { requestId: 'header-2' });
  assert.equal(value.replies.at(-1).data.present, false);
  const count = value.replies.length;
  for (const data of [null, {}, { requestId: 1 }, { requestId: 'x'.repeat(100) }, { requestId: 'header-1\n' }]) {
    assert.equal(value.header.keepAlive(value.user, value.original, data), false);
  }
  assert.equal(value.replies.length, count);
});

test('unbestätigte, doppelte und alte Antworten lösen keinen Befehl aus', () => {
  const value = setup({ automatic: false });
  assert.equal(value.commands.length, 0);
  value.reply({ requestId: 'fremd', present: true }); assert.equal(value.commands.length, 0);
  value.reply({ requestId: 'header-1', present: true });
  value.reply({ requestId: 'header-1', present: true }); assert.equal(value.commands.length, 1);
  value.tick(); value.time(15001); value.reply({ requestId: 'header-2', present: true });
  assert.equal(value.commands.length, 1);
  value.tick(); value.reply({ requestId: 'header-2', present: true });
  value.reply({ requestId: 'header-3', present: 'true' }); assert.equal(value.commands.length, 1);
});

test('Schließen verwirft offene Antworten; Wiederherstellen erzeugt keinen Befehlssturm', () => {
  const value = setup({ automatic: false }); value.event('pagehide');
  value.reply({ requestId: 'header-1', present: true });
  assert.equal(value.commands.length, 0); assert.equal(value.timers.size, 0);
  value.event('pageshow'); value.reply({ requestId: 'header-2', present: true });
  assert.equal(value.commands.length, 1);
  value.event('pagehide'); value.time(1000); value.event('pageshow');
  value.reply({ requestId: 'header-3', present: true }); assert.equal(value.commands.length, 1);
  value.tick(); value.reply({ requestId: 'header-4', present: true }); assert.equal(value.commands.length, 2);
  value.load(); value.event('pageshow'); assert.equal(value.timers.size, 1);
});

test('Transport- und Plattformfehler unterbrechen weder Header noch andere Aktionen', () => {
  const value = setup();
  value.client.executeSlashCommand = () => { throw new Error('Plattform nicht verfügbar'); };
  assert.doesNotThrow(() => value.tick());
  delete value.client.executeSlashCommand; assert.doesNotThrow(() => value.tick());
  value.transport.send = () => { throw new Error('Verbindung getrennt'); };
  assert.doesNotThrow(() => value.tick());
  value.transport.send = () => false; assert.doesNotThrow(() => value.tick());
  assert.equal(value.commands.length, 1); assert.equal(value.timers.size, 1);
});

test('der Mechanismus wird ausschließlich im gemeinsamen Spielekopf geladen', () => {
  const html = read('client/games-hub.html');
  assert.equal((html.match(/src="app\/hog-channel-keepalive.js"/g) || []).length, 1);
  assert.ok(html.indexOf('app/channel-theme.js') < html.indexOf('app/hog-channel-keepalive.js'));
  for (const id of Object.keys(require('../../config/game-packages')).filter(id => id !== 'shared')) {
    assert.ok(!read('client/games/' + id + '/index.html').includes('hog-channel-keepalive'));
  }
});
