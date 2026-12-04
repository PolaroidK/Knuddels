// Stufe 1: HOG-eigene Updateverträge über das gemeinsame Versionstor hinaus (Rechte, Zielmetadaten, Sperren, Wiederholung).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const sourceRoot = path.resolve(__dirname, '../../src/backend/core');
const files = ['main.js', 'app.config', 'server/core/HogReleaseMetadata.js', 'server/core/HogNamespace.js', 'server/core/HogAppUpdate.js', 'server/core/HogReleaseProbe.js', 'server/core/HogApplicationComposition.js', 'server/release-files/part-1.js', 'www/index.rfixture.html'];
const groups = [...files.reduce((map, file) => { const directory = path.posix.dirname(file); if (!map.has(directory)) map.set(directory, []); map.get(directory).push(path.posix.basename(file)); return map; }, new Map())];
const manager = { isAppManager: () => true, getNick: () => 'BeispielManager' };
const clone = value => JSON.parse(JSON.stringify(value));
function fixture(runningVersion = '1.0', runningBuild = 1) {
  const calls = { files: 0, update: 0, cache: 0, prepare: 0, messages: [] };
  const options = { target: { schema: 1, kind: 'release', version: '1.0', buildNumber: 1, parts: ['server/release-files/part-1.js'] }, groups: clone(groups), failure: '', busy: false, missing: '', mixed: false, changedFiles: ['main.js'] };
  const native = {
    updateAppFiles: () => { calls.files++; if (options.failure === 'files') throw Error('Dateifehler'); return options.changedFiles; },
    invalidateClientCache: () => { calls.cache++; },
    updateApp: () => { if (options.failure === 'update') throw Error('Warteschlange'); calls.update++; return 12; }
  };
  const context = vm.createContext({ HOG: { version: runningVersion, buildNumber: runningBuild, core: {} }, KnuddelsServer: {
    getDefaultBotUser: () => ({ sendPrivateMessage: text => calls.messages.push(text) }),
    getAppAccess: () => ({ getOwnInstance: () => ({ getRootInstance: () => native }) }),
    execute: file => {
      if (options.failure === 'probe') throw Error('Metadatenfehler');
      const value = file === 'server/core/HogReleaseMetadata.js' ? clone(options.target) : { schema: 1, kind: 'files', version: options.mixed ? '1.0' : options.target.version, buildNumber: options.target.buildNumber, part: 1, fileGroups: clone(options.groups) };
      context.HogReleaseProbe(value);
    },
    listFiles: directory => {
      if (options.failure === 'list') throw Error('Dateiliste');
      const group = groups.find(entry => entry[0] === directory);
      return group ? group[1].filter(name => (directory === '.' ? name : directory + '/' + name) !== options.missing) : [];
    }
  } });
  for (const file of ['HogReleaseProbe.js', 'HogAppUpdate.js']) vm.runInContext(fs.readFileSync(path.join(sourceRoot, file), 'utf8'), context);
  const announcement = { butlerText: () => 'Bestehende freigegebene Updateankündigung.' };
  const updater = context.HOG.core.createAppUpdate(() => { calls.prepare++; if (options.failure === 'prepare') throw Error('Vorbereitung'); }, announcement, { isBusy: () => options.busy });
  return { calls, options, context, updater, stage() { options.target.version = '1.1'; options.target.buildNumber = 2; } };
}

test('nur AppManager fordern ein Update an; andere Rollen lösen weder Dateiabgleich noch Neustart aus', () => {
  const f = fixture(); f.stage();
  for (const user of [{ isAppManager: () => false }, { isChannelModerator: () => true }, null]) assert.equal(f.updater.request(user), false);
  assert.deepEqual([f.calls.files, f.calls.prepare, f.calls.update], [0, 0, 0]);
  assert.equal(f.updater.request(manager), true); assert.deepEqual([f.calls.prepare, f.calls.update], [1, 1]);
});

test('ungültige Ziel- oder Laufmetadaten und unvollständige Dateipläne geben keine Freigabe; 1.10 bleibt von 1.1 unterscheidbar', () => {
  const cases = [
    ...['0.1', '1.0.0', '01.1', '1.01', '1.1\n', '', null].map(version => f => { f.options.target.version = version; }),
    ...[0, -1, 1, 1.5, '2', null, 9007199254740992].map(build => f => { f.options.target.buildNumber = build; }),
    f => { f.options.target.parts = []; }, f => { f.options.target.parts = ['../fremd.js']; }, f => { f.options.groups = []; },
    f => f.options.groups.push(['.', ['main.js']]), f => f.options.groups.push(['../server', ['fremd.js']]), f => { f.options.groups = [['.', ['main.js']]]; },
    f => { f.options.missing = 'www/index.rfixture.html'; }, f => { f.options.mixed = true; },
  ];
  for (const mutate of cases) {
    const f = fixture(); f.stage(); mutate(f);
    assert.ok(f.updater.request(manager, true).error); assert.deepEqual([f.calls.prepare, f.calls.update], [0, 0]);
  }
  for (const [version, build] of [['', 1], ['1.0.0', 1], ['1.0', 0], ['1.0', 1.5]]) {
    const f = fixture(version, build); f.stage(); assert.ok(f.updater.request(manager, true).error); assert.equal(f.calls.files, 0);
  }
  const f = fixture('1.1'); f.stage(); f.options.target.version = '1.10'; assert.equal(f.updater.request(manager, true).changed, true);
});

test('aktive Partien, parallele Prüfung, Shutdown und beide Lifecycle-Hooks sperren schon den Dateiabgleich', () => {
  const f = fixture(); f.stage(); f.options.busy = true;
  assert.match(f.updater.request(manager, true).error, /Partien/); assert.equal(f.calls.files, 0);
  f.options.busy = false; const execute = f.context.KnuddelsServer.execute; let nested;
  f.context.KnuddelsServer.execute = file => { nested = f.updater.request(manager, true); execute(file); };
  assert.equal(f.updater.request(manager, true).changed, true); assert.ok(nested.error); assert.equal(f.calls.update, 1);
  for (const hook of ['onPrepareShutdown', 'onShutdown']) {
    const stopped = fixture(); stopped.stage();
    vm.runInContext(fs.readFileSync(path.join(sourceRoot, 'HogLifecycle.js'), 'utf8'), stopped.context);
    stopped.context.HOG.core.createLifecycle({ updater: stopped.updater, drain: { start() {}, notifyShutdown() {} } })[hook]();
    assert.ok(stopped.updater.request(manager, true).error); assert.equal(stopped.calls.files, 0);
  }
});

test('Fehler vor der Annahme erlauben einen korrigierten Versuch, Fehler danach keinen zweiten Neustart', () => {
  for (const failure of ['files', 'probe', 'list', 'update']) {
    const f = fixture(); f.stage(); const previous = () => {}; f.context.HogReleaseProbe = previous;
    f.options.failure = failure; assert.ok(f.updater.request(manager, true).error); assert.equal(f.calls.prepare, 0); assert.equal(f.context.HogReleaseProbe, previous);
    f.options.failure = ''; assert.equal(f.updater.request(manager, true).changed, true); assert.equal(f.calls.update, 1);
  }
  const f = fixture(); f.stage(); f.options.failure = 'prepare';
  assert.equal(f.updater.request(manager, true).ok, true); assert.equal(f.calls.update, 1);
  assert.ok(f.updater.request(manager, true).error); assert.equal(f.calls.update, 1);
});
