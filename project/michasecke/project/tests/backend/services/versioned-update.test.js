'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const { runtimeToSource, distRoot } = require('../../../tools/project-layout');
const copy = value => JSON.parse(JSON.stringify(value));
let baseline;
vm.runInNewContext(fs.readFileSync(path.join(distRoot, 'server/release-metadata.js'), 'utf8'), { MichaseckeReleaseProbe: value => { baseline = copy(value); } });

// Laufender Stand des Fixtures ist fest 1.0 / Build 1; aus dem gebauten Stand stammt nur das Dateiinventar,
// damit die Prüfungen nicht von der jeweils aktuellen Produktversion abhängen.
function fixture() {
  const calls = { files: 0, cache: 0, update: 0 }, options = { target: Object.assign(copy(baseline), { version: '1.0', buildNumber: 1 }), files: ['config.js'], failure: '', missing: '', allowed: true };
  const App = { _isRunningInAllowedChannel: () => options.allowed, channelRestrictionMessage: 'gesperrt', _cleanText: value => String(value || ''),
    _finishUpdateCheck: status => status, _mayRunMichaseckeUpdate: user => user === 'manager', _isMichaseckeAdmin: user => user === 'manager',
    _stopAutoUpdateMonitor: () => {}, _shutdownApplication: () => true, _stopProfileAttendanceMonitor: () => {}, _stopPublicMessageDrain: () => {} };
  const root = {
    updateAppFiles: () => { calls.files++; if (options.failure === 'files') throw Error('Dateifehler'); return options.files; },
    invalidateClientCache: () => { calls.cache++; },
    updateApp: () => { if (options.failure === 'update') throw Error('Warteschlange'); calls.update++; return 5; }
  };
  const context = vm.createContext({ App, config: { version: '1.0', buildNumber: 1 }, KnuddelsServer: {
    getAppAccess: () => ({ getOwnInstance: () => ({ getRootInstance: () => root }) }),
    execute: () => { if (options.failure === 'probe') throw Error('Metadaten'); context.MichaseckeReleaseProbe(copy(options.target)); },
    listFiles: directory => {
      if (options.failure === 'list') throw Error('Dateiliste');
      const group = baseline.fileGroups.find(group => group[0] === directory);
      return group ? group[1].filter(name => (directory === '.' ? name : directory + '/' + name) !== options.missing) : [];
    }
  } });
  for (const file of ['server/infrastructure/release-probe.js', 'server/infrastructure/app-update-gateway.js', 'server/domain/update-file-report.js',
    'server/services/app-update-inspection-service.js', 'server/use-cases/run-auto-update.js', 'server/use-cases/run-michasecke-update-command.js',
    'server/use-cases/check-scheduled-updates.js', 'server/controllers/shutdown-controller.js']) {
    vm.runInContext(fs.readFileSync(runtimeToSource(file), 'utf8'), context);
  }
  const originalConfig = context.config;
  return { App, calls, options, context, originalConfig, stage: () => { options.target.version = '1.1'; options.target.buildNumber = 2; } };
}

test('gleiche Version sperrt Dateiänderungen, höheren Build und erzwungene Chatparameter', () => {
  for (const build of [1, 2]) {
    const f = fixture(); f.options.target.buildNumber = build;
    assert.equal(f.App._runMichaseckeUpdateCommand('manager', 'neustart').status.state, 'upToDate');
    assert.equal(f.App._runAutoUpdateFromAdmin('manager').status.state, 'upToDate');
    assert.equal(f.App._checkScheduledUpdates('timer').status.state, 'upToDate');
    assert.equal(f.calls.update, 0); assert.equal(f.calls.cache, 0);
    assert.equal(f.context.MichaseckeReleaseProbe, null);
  }
});

test('Versionswechsel mit höherem Build wird einmalig angefordert, auch nach bereits abgeglichenem Katalog', () => {
  const f = fixture(); f.stage(); f.options.files = [];
  assert.equal(f.App._inspectAppUpdates('manual').status.state, 'scheduled');
  assert.equal(f.App._inspectAppUpdates('manual').status.state, 'busy');
  assert.equal(f.calls.update, 1); assert.equal(f.calls.files, 1); assert.equal(f.calls.cache, 1);
  assert.equal(f.context.config, f.originalConfig); assert.equal(f.context.config.version, '1.0'); assert.equal(f.context.config.buildNumber, 1);
});

for (const version of ['0.1', '1.0.0', '01.1', '1.01', '1.1\n', '', null]) test('ungültige Zielversion gesperrt: ' + JSON.stringify(version), () => {
  const f = fixture(); f.stage(); f.options.target.version = version;
  assert.equal(f.App._inspectAppUpdates('manual').status.state, 'error'); assert.equal(f.calls.update, 0);
});
for (const build of [0, -1, 1, 1.5, '2', null, 9007199254740992]) test('ungültiger oder nicht höherer Build gesperrt: ' + JSON.stringify(build), () => {
  const f = fixture(); f.stage(); f.options.target.buildNumber = build;
  assert.equal(f.App._inspectAppUpdates('manual').status.state, 'error'); assert.equal(f.calls.update, 0);
});

test('1.10 und 1.1 bleiben unterschiedliche Versionen', () => {
  const f = fixture(); f.App._runningRelease.version = '1.1'; f.stage(); f.options.target.version = '1.10';
  assert.equal(f.App._inspectAppUpdates('manual').status.state, 'scheduled');
});

test('Teilupload wird abgelehnt und nach vollständiger Korrektur angenommen', () => {
  const f = fixture(); f.stage(); f.options.missing = 'www/index.html';
  assert.equal(f.App._inspectAppUpdates('manual').status.state, 'error'); assert.equal(f.calls.update, 0);
  f.options.missing = ''; assert.equal(f.App._inspectAppUpdates('manual').status.state, 'scheduled');
});

test('fehlende, doppelte und unzulässige Dateigruppen geben keine Freigabe', () => {
  for (const mutate of [t => { t.fileGroups = []; }, t => t.fileGroups.push(['.', ['main.js']]),
    t => t.fileGroups.push(['../server', ['fremd.js']]), t => { t.fileGroups = [['.', ['main.js']]]; },
    t => t.fileGroups.push(['www', [4]])]) {
    const f = fixture(); f.stage(); mutate(f.options.target);
    assert.equal(f.App._inspectAppUpdates('manual').status.state, 'error'); assert.equal(f.calls.update, 0);
  }
});

for (const failure of ['files', 'probe', 'list', 'update']) test('Fehler erlaubt korrigierten Wiederholungsversuch: ' + failure, () => {
  const f = fixture(); f.stage(); const previous = () => {}; f.context.MichaseckeReleaseProbe = previous;
  f.options.failure = failure; assert.equal(f.App._inspectAppUpdates('manual').status.state, 'error');
  assert.equal(f.App._runningRelease.checking, false); assert.equal(f.App._autoUpdateInProgress, false);
  assert.equal(f.context.MichaseckeReleaseProbe, previous);
  f.options.failure = ''; assert.equal(f.App._inspectAppUpdates('manual').status.state, 'scheduled'); assert.equal(f.calls.update, 1);
});

test('Rechte, Channel, parallele Prüfung und Shutdown bleiben geschützt', () => {
  const f = fixture(); f.stage(); f.App._runAutoUpdateFromAdmin('gast'); f.App._runMichaseckeUpdateCommand('gast'); assert.equal(f.calls.files, 0);
  f.options.allowed = false; assert.equal(f.App._inspectAppUpdates('manual').status.state, 'blocked'); assert.equal(f.calls.files, 0);
  f.options.allowed = true; f.App._runningRelease.checking = true; assert.equal(f.App._inspectAppUpdates('manual').status.state, 'busy');
  f.App._runningRelease.checking = false; f.App.onPrepareShutdown(); assert.equal(f.App._inspectAppUpdates('manual').status.state, 'busy'); assert.equal(f.calls.files, 0);
});

test('angenommene Anforderung bleibt trotz fehlgeschlagener Statusspeicherung dedupliziert', () => {
  const f = fixture(); f.stage(); f.App._finishUpdateCheck = () => { throw Error('Speicherfehler'); };
  assert.equal(f.App._inspectAppUpdates('manual').status.state, 'scheduled');
  assert.equal(f.App._inspectAppUpdates('manual').status.state, 'busy'); assert.equal(f.calls.update, 1);
});


test('unbekannter laufender Versions-/Buildstand sperrt bereits den Dateiabgleich', () => {
  for (const [version, build] of [['', 1], ['1.0.0', 1], ['1.0', 0], ['1.0', null], ['1.0', 1.5]]) {
    const f = fixture(); f.App._runningRelease.version = version; f.App._runningRelease.buildNumber = build;
    assert.equal(f.App._inspectAppUpdates('manual').status.state, 'error'); assert.equal(f.calls.files, 0);
  }
});
