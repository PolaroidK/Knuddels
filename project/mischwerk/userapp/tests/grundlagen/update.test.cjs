// Stufe 1: Versionstor von MischWerk. /update vergleicht keine Versionen, sondern startet nur neu, wenn neue
// Dateien da sind und der Dateiplan des neuen Builds vollständig auf dem Server liegt. Fehler scheitern geschlossen.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHarness } = require('../hilfen/knuddels.cjs');
const { readUpdatePlan } = require('../../tools/lib/update-plan.cjs');

// Harness, dessen listFiles den echten app/-Bestand abzüglich „missing“ liefert.
function guarded(options = {}) {
  const app = path.resolve(process.env.MISCHWERK_TEST_UPLOAD || path.resolve(__dirname, '../../app'));
  const missing = new Set(options.missing || []);
  let scope;
  function listFiles(folder) {
    const relative = folder === '.' ? '' : folder.replace(/\/$/, '');
    const entries = fs.readdirSync(path.join(app, relative), { withFileTypes: true })
      .filter(entry => !missing.has((relative ? relative + '/' : '') + entry.name))
      .map(entry => entry.name + (entry.isDirectory() ? '/' : ''));
    return options.list ? options.list(relative, entries) : entries;
  }
  const h = createHarness(undefined, { configureModules(value) { scope = value; }, serverMethods: { listFiles },
    readFile(file, source, probing) { return probing && file === 'server/app.js' && options.probe ? options.probe(source) : source; } });
  const owner = h.user(1, 'Otterchen', 'owner');
  return { h, owner, scope, update() { h.app.chatCommands.update(owner, ''); } };
}

test('Nur Appmanager und Channelinhaber dürfen /update, ohne Recht keine Cache- oder Neustartaktion', () => {
  const h = createHarness(), before = h.cacheInvalidations.length;
  for (const person of [h.user(1, 'Musikfreund'), h.user(3, 'ChannelCM', 'moderator'), h.user(4, 'Otterchen', 'listener')]) {
    h.app.chatCommands.update(person, '');
    assert.match(person.messages.at(-1), /Nur Appmanager/);
  }
  assert.equal(h.updateCalls.length, 0);
  assert.equal(h.cacheInvalidations.length, before);
  const manager = h.user(5, 'AppManager', 'manager'), session = h.open(manager);
  assert.equal(h.state(manager, session).user.canAdminister, false, 'Appmanager erhalten keine Verwaltung');
  h.app.chatCommands.update(manager, '');
  assert.equal(h.updateCalls.length, 1);
  const other = createHarness();
  other.app.chatCommands.update(other.user(6, 'Besitzer', 'owner'), '');
  assert.equal(other.updateCalls.length, 1, 'Channelinhaber sind laut API Appmanager');
});

test('Ohne neue Dateien kein Neustart; ein vollständiges Paket führt zu genau einem updateApp nach dem Cache', () => {
  const h = createHarness(), owner = h.user(2, 'Otterchen', 'owner'), order = [];
  const invalidate = h.rootInstance.invalidateClientCache, update = h.rootInstance.updateApp;
  h.rootInstance.invalidateClientCache = function () { order.push('cache'); return invalidate.call(this); };
  h.rootInstance.updateApp = function (...args) { order.push('update'); return update.apply(this, args); };
  h.rootInstance.availableFiles = [];
  h.app.chatCommands.update(owner, '');
  assert.equal(h.updateCalls.length, 0);
  assert.match(owner.messages.at(-1), /Keine neuen Dateien.*ohne Neustart/);
  assert.ok(owner.messages.at(-1).includes(h.config.version));
  h.rootInstance.availableFiles = ['server/maintenance.js', 'www/js/start.js'];
  const saved = JSON.stringify(h.store.data);
  h.app.chatCommands.update(owner, '');
  assert.deepEqual(order, ['cache', 'cache', 'update']);
  assert.equal(h.updateCalls.length, 1);
  assert.equal(JSON.stringify(h.store.data), saved, 'Vormerken verändert keine Daten');
  assert.match(owner.messages.at(-1), /Update vorgemerkt.*30 Sekunden.*Offene Musikwünsche/);
});

test('Fehlende Pflichtdatei sperrt den Neustart und nennt den relativen Pfad', () => {
  const f = guarded({ missing: ['server/users/nicklist-storage.js'] });
  f.h.rootInstance.availableFiles = [];
  f.update();
  assert.equal(f.h.updateCalls.length, 0);
  assert.match(f.owner.messages.at(-1), /Kein Neustart.*Es fehlen/);
  assert.ok(f.owner.messages.at(-1).includes('server/users/nicklist-storage.js'));
});

test('Fehlerhafte listFiles-API, ungültiger Dateiplan und API-Fehler scheitern geschlossen und bleiben privat', () => {
  for (const method of [undefined, () => { throw Error('private-server-path'); }, () => null]) {
    const f = guarded(); f.scope.KnuddelsServer.listFiles = method; f.update();
    assert.equal(f.h.updateCalls.length, 0); assert.match(f.owner.messages.at(-1), /Kein Neustart/);
    assert.doesNotMatch(JSON.stringify(f.h.logs) + JSON.stringify(f.owner.messages), /private-server-path/);
  }
  for (const change of [plan => { plan.schema = 2; }, plan => { plan.directories.server.push('../outside'); }, plan => { plan.directories.private = ['secret']; }]) {
    const f = guarded({ probe(source) { const plan = readUpdatePlan(source); change(plan); return 'MischWerkUpdateProbe(' + JSON.stringify(plan) + ');'; } });
    const modules = f.scope.MischWerkModules, config = f.scope.MischWerkConfig;
    f.update();
    assert.equal(f.h.updateCalls.length, 0); assert.match(f.owner.messages.at(-1), /Kein Neustart/);
    assert.equal(f.scope.MischWerkModules, modules); assert.equal(f.scope.MischWerkConfig, config);
  }
  const h = createHarness(), owner = h.user(2, 'Otterchen', 'owner'), update = h.rootInstance.updateApp;
  h.rootInstance.updateApp = () => { throw new Error('Private interne Angaben'); };
  h.app.chatCommands.update(owner, '');
  assert.match(owner.messages.at(-1), /Update fehlgeschlagen/);
  assert.doesNotMatch(JSON.stringify(h.logs) + JSON.stringify(owner.messages), /Private interne/);
  h.rootInstance.updateApp = update; h.app.chatCommands.update(owner, '');
  assert.equal(h.updateCalls.length, 1, 'Nach einem Fehler bleibt /update erneut möglich');
});

test('Native Java-Stringwrapper und pfadbezogene listFiles-Ergebnisse werden verarbeitet', () => {
  for (const prefix of ['', './', '/']) {
    const f = guarded({ list(folder, entries) { return entries.map(name => new String(prefix + (folder ? folder + '/' : '') + name)); } });
    f.update();
    assert.equal(f.h.updateCalls.length, 1);
    assert.match(f.owner.messages.at(-1), /Update vorgemerkt/);
  }
});
