// Stufe 1: Michasecke-eigene Updateverträge über das gemeinsame Versionstor hinaus (Rechte, Channel,
// Zielmetadaten, Sperren, Wiederholung). Das Dateiinventar stammt aus dem gebauten Stand (vorher npm run build).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { areaPaths } = require('../../../../tools/testing/paths.cjs');
const { BACKEND, loadAppModule } = require('../hilfen/app-modul');

const copy = value => JSON.parse(JSON.stringify(value));
const descriptor = path.join(areaPaths('michasecke').distRoot, 'server', 'release-metadata.js');
let baseline;
if (fs.existsSync(descriptor)) {
  vm.runInNewContext(fs.readFileSync(descriptor, 'utf8'), { MichaseckeReleaseProbe: value => { baseline = copy(value); } });
}
const MODULES = ['infrastructure/release-probe.js', 'infrastructure/app-update-gateway.js', 'domain/update-file-report.js',
  'application/services/app-update-inspection-service.js', 'application/use-cases/run-auto-update.js',
  'application/use-cases/run-michasecke-update-command.js', 'application/use-cases/check-scheduled-updates.js',
  'controllers/shutdown-controller.js'];

// Laufender Stand ist fest 1.0 / Build 1; aus dem gebauten Stand stammt nur das Dateiinventar.
function fixture() {
  assert.ok(baseline, `Gebauter Stand fehlt: ${descriptor} (vorher bauen).`);
  const calls = { files: 0, cache: 0, update: 0 };
  const options = { target: Object.assign(copy(baseline), { version: '1.0', buildNumber: 1 }), files: ['config.js'], failure: '', missing: '', allowed: true };
  const App = { _isRunningInAllowedChannel: () => options.allowed, channelRestrictionMessage: 'gesperrt', _cleanText: value => String(value || ''),
    _finishUpdateCheck: status => status, _mayRunMichaseckeUpdate: user => user === 'manager', _isMichaseckeAdmin: user => user === 'manager',
    _stopAutoUpdateMonitor: () => {}, _shutdownApplication: () => true, _stopProfileAttendanceMonitor: () => {}, _stopPublicMessageDrain: () => {} };
  const root = {
    updateAppFiles: () => { calls.files++; if (options.failure === 'files') throw Error('Dateifehler'); return options.files; },
    invalidateClientCache: () => { calls.cache++; },
    updateApp: () => { if (options.failure === 'update') throw Error('Warteschlange'); calls.update++; return 5; },
  };
  const context = vm.createContext({ App, config: { version: '1.0', buildNumber: 1 }, KnuddelsServer: {
    getAppAccess: () => ({ getOwnInstance: () => ({ getRootInstance: () => root }) }),
    execute: () => { if (options.failure === 'probe') throw Error('Metadaten'); context.MichaseckeReleaseProbe(copy(options.target)); },
    listFiles: directory => {
      if (options.failure === 'list') throw Error('Dateiliste');
      const group = baseline.fileGroups.find(entry => entry[0] === directory);
      return group ? group[1].filter(name => (directory === '.' ? name : directory + '/' + name) !== options.missing) : [];
    },
  } });
  for (const file of MODULES) vm.runInContext(fs.readFileSync(path.join(BACKEND, file), 'utf8'), context);
  const inspect = () => App._inspectAppUpdates('manual').status.state;
  return { App, calls, options, context, inspect, stage: () => { options.target.version = '1.1'; options.target.buildNumber = 2; } };
}

test('Update dürfen nur MCMs und das Betreiberkonto „Chip und Chap“ anfordern', () => {
  const App = loadAppModule('infrastructure/admin-access-policy.js', { _cleanText: value => String(value || ''), _isRunningInAllowedChannel: () => true });
  for (const [nick, mcm, allowed] of [['MCM', true, true], ['Chip und Chap', false, true], ['Chip', false, false], ['Gast', false, false]]) {
    assert.equal(App._mayRunMichaseckeUpdate({ getNick: () => nick, isChannelModerator: () => mcm }), allowed, nick);
  }
});

test('fehlende Rechte, fremder Channel, laufende Prüfung und Shutdown sperren schon den Dateiabgleich', () => {
  const f = fixture(); f.stage();
  f.App._runAutoUpdateFromAdmin('gast'); f.App._runMichaseckeUpdateCommand('gast'); assert.equal(f.calls.files, 0);
  f.options.allowed = false; assert.equal(f.inspect(), 'blocked');
  f.options.allowed = true; f.App._runningRelease.checking = true; assert.equal(f.inspect(), 'busy');
  f.App._runningRelease.checking = false; f.App.onPrepareShutdown(); assert.equal(f.inspect(), 'busy');
  assert.equal(f.calls.files, 0);
});

test('gleiche Version sperrt Chatbefehl, Verwaltung und Zeitplan auch bei höherem Build', () => {
  for (const build of [1, 2]) {
    const f = fixture(); f.options.target.buildNumber = build;
    assert.equal(f.App._runMichaseckeUpdateCommand('manager', 'neustart').status.state, 'upToDate');
    assert.equal(f.App._runAutoUpdateFromAdmin('manager').status.state, 'upToDate');
    assert.equal(f.App._checkScheduledUpdates('timer').status.state, 'upToDate');
    assert.deepEqual([f.calls.update, f.calls.cache], [0, 0]);
    assert.equal(f.context.MichaseckeReleaseProbe, null);
  }
});

test('ungültige Ziel- oder Laufmetadaten, Teilupload und unzulässige Dateigruppen geben keine Freigabe; 1.10 bleibt von 1.1 unterscheidbar', () => {
  const cases = [
    ...['0.1', '1.0.0', '01.1', '1.01', '1.1\n', '', null].map(version => f => { f.options.target.version = version; }),
    ...[0, -1, 1, 1.5, '2', null, 9007199254740992].map(build => f => { f.options.target.buildNumber = build; }),
    f => { f.options.target.fileGroups = []; }, f => f.options.target.fileGroups.push(['.', ['main.js']]),
    f => f.options.target.fileGroups.push(['../server', ['fremd.js']]), f => { f.options.target.fileGroups = [['.', ['main.js']]]; },
    f => f.options.target.fileGroups.push(['www', [4]]), f => { f.options.missing = 'www/index.html'; },
    ...[['', 1], ['1.0.0', 1], ['1.0', 0], ['1.0', null], ['1.0', 1.5]].map(([version, build]) => f => {
      f.App._runningRelease.version = version; f.App._runningRelease.buildNumber = build;
    }),
  ];
  for (const mutate of cases) {
    const f = fixture(); f.stage(); mutate(f);
    assert.equal(f.inspect(), 'error', mutate.toString()); assert.equal(f.calls.update, 0);
  }
  const f = fixture(); f.App._runningRelease.version = '1.1'; f.stage(); f.options.target.version = '1.10';
  assert.equal(f.inspect(), 'scheduled');
});

test('Fehler erlauben einen korrigierten Versuch; eine angenommene Anforderung bleibt trotz Speicherfehler einmalig', () => {
  for (const failure of ['files', 'probe', 'list', 'update']) {
    const f = fixture(); f.stage(); const previous = () => {}; f.context.MichaseckeReleaseProbe = previous;
    f.options.failure = failure; assert.equal(f.inspect(), 'error', failure);
    assert.equal(f.App._runningRelease.checking, false); assert.equal(f.App._autoUpdateInProgress, false);
    assert.equal(f.context.MichaseckeReleaseProbe, previous, 'Die vorherige Probe muss wiederhergestellt sein.');
    f.options.failure = ''; assert.equal(f.inspect(), 'scheduled'); assert.equal(f.calls.update, 1);
  }
  const f = fixture(); f.stage(); f.App._finishUpdateCheck = () => { throw Error('Speicherfehler'); };
  assert.equal(f.inspect(), 'scheduled'); assert.equal(f.inspect(), 'busy'); assert.equal(f.calls.update, 1);
});
