// Verbindet den echten ausgelieferten Header-Client mit dem AppRunner und Backend.
// Die lokale Uhr ersetzt Wartezeit; eine Knuddels-Logoutwirkung wird nicht simuliert.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { recycleBuild } = require('./recycleBuild');
const { BUILD: build, DIST: dist, EMULATOR } = require('./areaPaths');
const { AppRunner } = require(path.join(EMULATOR, 'runtime', 'appRunner'));
fs.mkdirSync(build, { recursive: true });
const temporary = fs.mkdtempSync(path.join(build, 'channel-connection-'));
const runner = new AppRunner(dist, { appName: 'OnlyMen-Abnahme', botNick: 'James' }, { persistenceRoot: temporary });
const errors = [], responses = [], commands = [], replies = [], timers = new Map(), lifecycle = {};
let client, currentHeader, now = 0, timerId = 0, hold = false;
runner.eventHandler = {
  onLog(level, text) { if (level === 'error') errors.push(text); },
  onSessionEvent(nick, sessionId, type, data) {
    if (type !== 'onlymen:channel:presence') return;
    responses.push({ nick, sessionId, data });
    if (nick !== 'AbnahmeSender' || sessionId !== currentHeader?._sessionId || !client) return;
    if (hold) replies.push(data); else client.receive({ data });
  }
};
function advance(milliseconds) {
  const end = now + milliseconds;
  let steps = 0;
  while (true) {
    const next = [...timers].filter(([, timer]) => timer.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
    if (!next) break;
    assert(++steps < 100, 'Keine Timer-Aufrufserie');
    now = next[1].at; timers.delete(next[0]); next[1].callback();
  }
  now = end;
}
try {
  runner.start();
  runner.userJoin('AbnahmeSender', 'Male', 25, false, 'Browser', true);
  runner.userJoin('AbnahmeZiel', 'Male', 26, false, 'Browser', true);
  const user = runner.onlineUsers.get('AbnahmeSender');
  currentHeader = user._sessions.find(session => session._viewModeName === 'Headerbar');
  assert(currentHeader, 'Der echte App-Start erzeugt die Headerbar');
  const clientCode = fs.readFileSync(path.join(dist, 'www/app/only-men-header-keepalive.js'), 'utf8');
  client = {
    Date: class extends Date { constructor(...args) { super(...(args.length ? args : [now])); } },
    setTimeout(callback, delay) { const id = ++timerId; timers.set(id, { callback, at: now + delay }); return id; },
    clearTimeout(id) { timers.delete(id); },
    addEventListener(type, callback) { lifecycle[type] = callback; },
    Client: {
      addEventListener(type, callback) { assert.equal(type, 'onlymen:channel:presence'); client.receive = callback; },
      sendEvent(type, data) { runner.handleClientEvent(user.getNick(), currentHeader._sessionId, type, data); },
      executeSlashCommand(command) { commands.push({ command, at: now }); }
    }
  };
  client.window = client;
  vm.createContext(client);
  vm.runInContext(clientCode, client);
  assert.equal(commands.length, 1, 'Geöffneter Header genügt ohne Eingabe');
  assert.equal(commands[0].command, '/confirm');
  vm.runInContext(clientCode, client);
  lifecycle.pageshow();
  assert.equal(timers.size, 1, 'Wiederholtes Laden und pageshow erzeugen keinen zweiten Timer');
  advance(60000);
  assert.equal(commands.length, 2, 'Minutenaufruf ohne Nutzereingabe');
  runner.handleClientEvent(user.getNick(), currentHeader._sessionId, 'openLounge', {});
  assert.equal(user.getAppContentSession(runner.vmContext.AppViewMode.Headerbar), currentHeader);
  advance(60000);
  assert.equal(commands.length, 3, 'Öffnen eines Overlays unterbricht den Header nicht');

  // Der Backendvertrag erlaubt gleichwertige API-Wrapper, aber keine anderen Ansichten.
  const wrapper = Object.create(currentHeader);
  wrapper.getOpenTimestamp = () => new Date(currentHeader.getOpenTimestamp().getTime());
  runner.appInstance.onEventReceived(user, 'onlymen:channel:keepalive', { requestId: 'onlymen-header-999' }, wrapper);
  assert.equal(responses.at(-1).data.present, true, 'Gleichwertiger Session-Wrapper bleibt gültig');
  wrapper.getOpenTimestamp = () => new Date(currentHeader.getOpenTimestamp().getTime() - 1);
  runner.appInstance.onEventReceived(user, 'onlymen:channel:keepalive', { requestId: 'onlymen-header-998' }, wrapper);
  assert.equal(responses.at(-1).data.present, false, 'Veraltete Header-Sitzung wird abgewiesen');
  const overlay = user._sessions.find(session => session._viewModeName === 'Overlay');
  runner.handleClientEvent(user.getNick(), overlay._sessionId, 'onlymen:channel:keepalive', { requestId: 'onlymen-header-997' });
  assert.equal(responses.at(-1).data.present, false, 'Overlay erhält keine Header-Freigabe');
  const responseCount = responses.length;
  runner.handleClientEvent('AbnahmeZiel', currentHeader._sessionId, 'onlymen:channel:keepalive', { requestId: 'onlymen-header-996' });
  runner.handleClientEvent(user.getNick(), currentHeader._sessionId, 'onlymen:channel:keepalive', { requestId: 'fremde-kennung' });
  assert.equal(responses.length, responseCount, 'Fremde Sitzung und ungültige Anfrage werden verworfen');

  user._isOnline = false;
  advance(60000);
  assert.equal(commands.length, 3, 'Keine Ausführung nach Channel-Verlassen');
  assert.equal(timers.size, 0, 'Negative Anwesenheitsantwort beendet beide Timer');
  user._isOnline = true;
  hold = true;
  lifecycle.pageshow();
  assert.equal(replies.length, 1);
  advance(15000);
  client.receive({ data: replies.shift() });
  assert.equal(commands.length, 3, 'Verspätete Freigabe wird verworfen');
  advance(60000);
  const valid = replies.shift();
  client.receive({ data: { requestId: 'onlymen-header-0', present: true } });
  assert.equal(commands.length, 3, 'Fremde Antwortkennung führt keinen Befehl aus');
  client.receive({ data: valid });
  client.receive({ data: valid });
  assert.equal(commands.length, 4, 'Gültige Freigabe wird genau einmal ausgeführt');
  assert.equal(timers.size, 1);
  lifecycle.pagehide();
  advance(180000);
  assert.equal(commands.length, 4, 'Geschlossener Header führt keine Befehle aus');
  assert.equal(timers.size, 0);
  hold = false;
  lifecycle.pageshow();
  assert.equal(commands.length, 5, 'Wiederhergestellter Header startet genau einmal');
  lifecycle.pagehide();
  assert.deepEqual(errors, []);
  console.log('Channel-Verbindung: echter Build, AppRunner, zwei Konten, Sessionbindung, Timer, Antworten, Verlassen und Wiederaufnahme bestanden.');
} finally {
  runner.shutdown();
  const relative = path.relative(build, path.resolve(temporary));
  assert(relative && !relative.startsWith('..') && !path.isAbsolute(relative), 'Isolierter Build-Testpfad');
  recycleBuild(temporary);
}
