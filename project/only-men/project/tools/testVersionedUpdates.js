// Versionswechsel am echten AppRunner mit isoliertem Dateistand und ohne FTP prüfen.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { recycleBuild } = require('./recycleBuild');
const { BUILD: build, DIST: dist, EMULATOR } = require('./areaPaths');
const { AppRunner } = require(path.join(EMULATOR, 'runtime', 'appRunner'));
fs.mkdirSync(build, { recursive: true });
const temporary = fs.mkdtempSync(path.join(build, 'onlymen-update-integration-'));
const app = path.join(temporary, 'app');
fs.cpSync(dist, app, { recursive: true });
const runner = new AppRunner(app, { appName: 'OnlyMen-Updateprüfung' }, { persistenceRoot: path.join(temporary, 'data') });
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
  user.isAppManager = () => true;
  // Der Emulator liefert frische API-Wrapper. Nur diese drei Plattformaktionen
  // werden innerhalb der VM modelliert; execute/listFiles lesen den echten Teststand.
  context.recordUpdateFileCheck = () => { fileChecks++; };
  context.recordUpdateCache = () => { cacheInvalidations++; };
  context.recordUpdateRequest = () => { updates.push(true); };
  vm.runInContext(`KnuddelsServer.getAppAccess = function() {
    return { getOwnInstance: function() { return { getRootInstance: function() { return {
      updateAppFiles: function() { recordUpdateFileCheck(); return ['server/core/OnlyMenRelease.js']; },
      invalidateClientCache: function() { recordUpdateCache(); },
      updateApp: function() { recordUpdateRequest(); return 1; }
    }; } }; } };
  };`, context);
  const descriptor = path.join(app, 'server/core/OnlyMenRelease.js');
  let release;
  vm.runInNewContext(fs.readFileSync(descriptor, 'utf8'), { OnlyMenReleaseProbe: value => { release = JSON.parse(JSON.stringify(value)); } });
  function stage(version, buildNumber) {
    release.version = version; release.buildNumber = buildNumber;
    fs.writeFileSync(descriptor, 'if (typeof OnlyMenReleaseProbe === "function") { OnlyMenReleaseProbe(' + JSON.stringify(release) + '); }\n');
  }
  const runningVersion = vm.runInContext('OM.version', context), runningBuild = vm.runInContext('OM.buildNumber', context);
  const nextVersion = runningVersion.split('.')[0] + '.' + (Number(runningVersion.split('.')[1]) + 1);
  const request = () => runner.appInstance.chatCommands.update(user);
  stage(runningVersion, runningBuild + 1); request(); assert.equal(updates.length, 0);
  stage(nextVersion, runningBuild + 1);
  const required = path.join(app, 'server/core/OnlyMenApplication.js');
  fs.renameSync(required, required + '.missing'); request(); assert.equal(updates.length, 0);
  fs.renameSync(required + '.missing', required);
  request(); assert.equal(updates.length, 1, JSON.stringify({ messages, errors, fileChecks, cacheInvalidations }));
  assert.equal(cacheInvalidations, 1);
  const before = fileChecks; request(); assert.equal(updates.length, 1); assert.equal(fileChecks, before);
  assert.equal(vm.runInContext('OM.version', context), runningVersion);
  assert.equal(vm.runInContext('OM.buildNumber', context), runningBuild);
  assert.equal(vm.runInContext('OnlyMenReleaseProbe', context), null);
  assert.deepEqual(errors, []);
  console.log('AppRunner: gleiche Version blockiert, Teilupload abgelehnt, korrigierter Versionswechsel einmalig angefordert; laufender Stand erhalten.');
} finally {
  runner.shutdown(); recycleBuild(temporary);
}
