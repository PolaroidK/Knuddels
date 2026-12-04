// Stufe 2: App-Grundtest am echten AppRunner auf dem gebauten Stand (vorher npm run build). Den App-Start selbst
// prüft bereits das Versionstor; hier zählt die Kernaktion: Kaffee im Wohnzimmer und erhaltener Raumzustand nach Neustart.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { areaPaths, tempDir } = require('../../../tools/testing/paths.cjs');
const { emulatorRoot } = require('../../../tools/userapp-paths.cjs');
const { distRoot } = areaPaths('michasecke');
// Obergrenze für Ereignisse und pageData (panelPayloadLimit).
const PAYLOAD_LIMIT = 9500;

function start(persistenceRoot) {
  const { AppRunner } = require(path.join(emulatorRoot, 'runtime', 'appRunner'));
  const shown = [], events = [], errors = [];
  const runner = new AppRunner(distRoot, { appName: 'Michasecke', channelName: 'michasecke' }, { persistenceRoot });
  runner.setEventHandler(new Proxy({}, { get: (_, event) => (...args) => {
    if (event === 'onAppContentShow') shown.push({ nick: args[0], sessionId: args[1], viewMode: args[4], pageData: args[3] });
    if (event === 'onSessionEvent') events.push({ type: args[2], data: args[3] });
    if (event === 'onLog' && args[0] === 'error') errors.push(args[1]);
  } }));
  runner.start();
  return { runner, shown, events, errors };
}

test('Michasecke: Headerbar öffnen, Kaffee-Aktion ausführen, Raumzustand übersteht Neustart', t => {
  assert.ok(fs.existsSync(distRoot), `Gebauter Stand fehlt: ${distRoot} (vorher bauen).`);
  const persistenceRoot = path.join(tempDir('michasecke', { t, prefix: 'grundtest-' }), 'data');
  let app = start(persistenceRoot);
  t.after(() => app.runner.shutdown());

  app.runner.userJoin('Alex', 'Male', 30, false);
  const panel = app.shown.find(item => item.nick === 'Alex');
  assert.equal(panel?.viewMode, 'Headerbar');
  app.runner.handleClientEvent('Alex', panel.sessionId, 'performInteraction', { action: 'coffee', targetUserId: '' });
  const room = app.runner.appInstance._loadRoomState();
  assert.equal(room.catMood, 'curious');
  assert.ok(app.events.every(item => JSON.stringify(item.data).length <= PAYLOAD_LIMIT), 'Ein Ereignis überschreitet die Plattformgrenze.');
  assert.deepEqual(app.errors, []);

  app.runner.shutdown();
  app = start(persistenceRoot);
  assert.deepEqual(app.runner.appInstance._loadRoomState(), room, 'Der Raumzustand muss den Neustart überstehen.');
});
