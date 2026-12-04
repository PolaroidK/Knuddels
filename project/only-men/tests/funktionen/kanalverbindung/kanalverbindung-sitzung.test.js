// Stufe 3: Der /confirm-Workaround der Headerbar läuft mit genau einem Timer und nur für die aktuelle
// Header-Sitzung der anwesenden Person. Echter Header-Client am AppRunner, Zeit über die gemeinsame Uhr.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { areaPaths, tempDir } = require('../../../../tools/testing/paths.cjs');
const { createClock } = require('../../../../tools/testing/clock.cjs');

const { emulatorRoot } = require('../../../../tools/userapp-paths.cjs');
const { distRoot } = areaPaths('only-men');

test('ein Timer je Header-Sitzung, fremde, veraltete und Overlay-Sitzungen erhalten keine Freigabe, Verlassen beendet den Timer', t => {
  assert.ok(fs.existsSync(path.join(distRoot, 'main.js')), `Gebauter Stand fehlt: ${distRoot} (vorher npm run build).`);
  const { AppRunner } = require(path.join(emulatorRoot, 'runtime', 'appRunner'));
  const runner = new AppRunner(distRoot, { appName: 'OnlyMen', botNick: 'James' }, { persistenceRoot: tempDir('only-men', { t, prefix: 'kanal-' }) });
  const clock = createClock(), errors = [], responses = [], commands = [], lifecycle = {};
  let client, header;
  runner.setEventHandler({
    onLog(level, text) { if (level === 'error') errors.push(text); },
    onSessionEvent(nick, sessionId, type, data) {
      if (type !== 'onlymen:channel:presence') return;
      responses.push(data);
      if (nick === 'Sender' && sessionId === header?._sessionId && client?.receive) client.receive({ data });
    },
  });
  t.after(() => runner.shutdown());
  runner.start();
  const user = runner.userJoin('Sender', 'Male', 25, false, 'Browser', true);
  runner.userJoin('Fremder', 'Male', 26, false, 'Browser', true);
  header = user._sessions.find(session => session._viewModeName === 'Headerbar');
  const code = fs.readFileSync(path.join(distRoot, 'www/app/only-men-header-keepalive.js'), 'utf8');
  client = vm.createContext({
    Date: clock.Date, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout,
    addEventListener(type, callback) { lifecycle[type] = callback; },
    Client: {
      addEventListener(type, callback) { client.receive = callback; },
      sendEvent(type, data) { runner.handleClientEvent('Sender', header._sessionId, type, data); },
      executeSlashCommand(command) { commands.push(command); },
    },
  });
  client.window = client;
  vm.runInContext(code, client);
  vm.runInContext(code, client);
  lifecycle.pageshow();
  assert.equal(clock.pending(), 1, 'Wiederholtes Laden und pageshow erzeugen keinen zweiten Timer.');
  assert.deepEqual(commands, ['/confirm'], 'Die geöffnete Headerbar genügt ohne Eingabe.');
  clock.advance(60000);
  assert.equal(commands.length, 2);

  const keepalive = (session, nick = 'Sender', requestId = 'onlymen-header-999') =>
    runner.handleClientEvent(nick, session._sessionId, 'onlymen:channel:keepalive', { requestId });
  const stale = Object.create(header);
  stale.getOpenTimestamp = () => new Date(header.getOpenTimestamp().getTime() - 1);
  runner.appInstance.onEventReceived(user, 'onlymen:channel:keepalive', { requestId: 'onlymen-header-998' }, stale);
  assert.equal(responses.at(-1).present, false, 'Eine veraltete Header-Sitzung wird abgewiesen.');
  runner.handleClientEvent('Sender', header._sessionId, 'openLounge', {});
  keepalive(user._sessions.find(session => session._viewModeName === 'Overlay'));
  assert.equal(responses.at(-1).present, false, 'Ein Overlay erhält keine Header-Freigabe.');
  const count = responses.length;
  keepalive(header, 'Fremder');
  keepalive(header, 'Sender', 'fremde-kennung');
  assert.equal(responses.length, count, 'Fremde Sitzung und ungültige Anfrage werden verworfen.');

  user._isOnline = false;
  clock.advance(60000);
  assert.equal(commands.length, 2, 'Nach dem Verlassen des Channels läuft kein Befehl mehr.');
  assert.equal(clock.pending(), 0);
  assert.deepEqual(errors, []);
});
