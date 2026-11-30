// Versionswechsel am echten AppRunner mit isoliertem Dateistand und ohne FTP prüfen.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const { buildRoot: build, distRoot, emulatorRoot } = require('../../tools/project-layout');
const { AppRunner } = require(path.join(emulatorRoot, 'runtime', 'appRunner'));
const { recycleBuild } = require('../../tools/recycle-build');
fs.mkdirSync(build, { recursive: true });
test('AppRunner: Versionssperre, vollständiger Dateistand und unveränderter Prozessstand', () => {
const temporary = fs.mkdtempSync(path.join(build, 'michasecke-update-integration-'));
const app = path.join(temporary, 'app');
fs.cpSync(distRoot, app, { recursive: true });
const runner = new AppRunner(app, { appName: 'Michasecke', channelName: 'michasecke' }, { persistenceRoot: path.join(temporary, 'data') });
const errors = [], updates = [], messages = [];
let fileChecks = 0, cacheInvalidations = 0;
runner.eventHandler = new Proxy({}, { get: (_, event) => (...args) => {
  if (event === 'onLog' && args[0] === 'error') errors.push(args[1]);
  if (event === 'onPrivateMessage') messages.push(args[2]);
} });
try {
  runner.start();
  runner.userJoin('UpdatePruefung', 'Male', 25, false, 'Browser', true);
  const user = runner.onlineUsers.get('UpdatePruefung'), context = runner.vmContext;
  user.isChannelModerator = () => true;
  // Der Emulator liefert frische API-Wrapper. Nur diese drei Plattformaktionen
  // werden innerhalb der VM modelliert; execute/listFiles lesen den echten Teststand.
  context.recordUpdateFileCheck = () => { fileChecks++; };
  context.recordUpdateCache = () => { cacheInvalidations++; };
  context.recordUpdateRequest = () => { updates.push(true); };
  vm.runInContext(`KnuddelsServer.getAppAccess = function() {
    return { getOwnInstance: function() { return { getRootInstance: function() { return {
      updateAppFiles: function() { recordUpdateFileCheck(); return ['server/release-metadata.js']; },
      invalidateClientCache: function() { recordUpdateCache(); },
      updateApp: function() { recordUpdateRequest(); return 1; }
    }; } }; } };
  };`, context);
  const descriptor = path.join(app, 'server/release-metadata.js');
  let release;
  vm.runInNewContext(fs.readFileSync(descriptor, 'utf8'), { MichaseckeReleaseProbe: value => { release = JSON.parse(JSON.stringify(value)); } });
  function stage(version, buildNumber) {
    release.version = version; release.buildNumber = buildNumber;
    fs.writeFileSync(descriptor, 'if (typeof MichaseckeReleaseProbe === "function") { MichaseckeReleaseProbe(' + JSON.stringify(release) + '); }\n');
  }
  const runningVersion = vm.runInContext('config.version', context), runningBuild = vm.runInContext('config.buildNumber', context);
  const nextVersion = runningVersion.split('.')[0] + '.' + (Number(runningVersion.split('.')[1]) + 1);
  const request = () => runner.appInstance.chatCommands.update(user);
  stage(runningVersion, runningBuild + 1); request(); assert.equal(updates.length, 0);
  stage(nextVersion, runningBuild + 1);
  const required = path.join(app, 'server/services/app-update-inspection-service.js');
  fs.renameSync(required, required + '.missing'); request(); assert.equal(updates.length, 0);
  assert.equal(errors.length, 1); assert.match(errors[0], /Unvollständiges Updatepaket/); errors.length = 0;
  fs.renameSync(required + '.missing', required);
  request(); assert.equal(updates.length, 1, JSON.stringify({ messages, errors, fileChecks, cacheInvalidations }));
  assert.equal(cacheInvalidations, 1);
  const before = fileChecks; request(); assert.equal(updates.length, 1); assert.equal(fileChecks, before);
  assert.equal(vm.runInContext('config.version', context), runningVersion);
  assert.equal(vm.runInContext('config.buildNumber', context), runningBuild);
  assert.equal(vm.runInContext('MichaseckeReleaseProbe', context), null);
  assert.deepEqual(errors, []);
  console.log('AppRunner: gleiche Version blockiert, Teilupload abgelehnt, korrigierter Versionswechsel einmalig angefordert; laufender Stand erhalten.');
} finally {
  runner.shutdown(); recycleBuild(temporary);
}

});
