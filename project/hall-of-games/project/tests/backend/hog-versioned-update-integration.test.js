// Echte HOG-Komposition und Dateien; native Updateaktionen bleiben innerhalb der Simulation.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { AREA_ROOT: root, BUILD_ROOT: build, EMULATOR_ROOT } = require('../../tools/areaPaths');
// Gemeinsame Emulator-Laufzeit aus dem Bereich emulator desselben Repositories.
const { AppRunner } = require(path.join(EMULATOR_ROOT, 'runtime', 'appRunner'));
const { recycleBuild } = require('../../tools/recycleBuild');
const dist = path.join(build, 'dist');

test('HOG-AppRunner: Versionstor, vollständiges echtes Inventar und unveränderter Prozessstand', () => {
  fs.mkdirSync(build, { recursive: true });
  const temporary = fs.mkdtempSync(path.join(build, 'hog-update-integration-'));
  const runner = new AppRunner(dist, { appName: 'HOG', appVersion: '1.0', channelName: 'Hall of Games' }, { persistenceRoot: temporary });
  const errors = [], updates = [], messages = [];
  let targetVersion = '1.0', targetBuild = 2, missing = '', fileChecks = 0, cacheChecks = 0;
  runner.setEventHandler(new Proxy({}, { get: (_, event) => (...args) => {
    if (event === 'onLog' && args[0] === 'error') errors.push(args[1]);
    if (event === 'onPrivateMessage') messages.push(args[2]);
  } }));
  try {
    runner.start(); runner.userJoin('BeispielManager', 'Male', 30, {}, 'Browser', true);
    const user = runner.onlineUsers.get('BeispielManager'), context = runner.vmContext;
    user.isAppManager = () => true;
    context.recordFileCheck = () => { fileChecks++; };
    context.recordCache = () => { cacheChecks++; };
    context.recordUpdate = () => updates.push(true);
    // Tatsächliche erzeugte Datenproben lesen. Nur deren simulierte Zielversion
    // ändern; keine Dateien des geprüften dist/-Stands umschreiben.
    context.executeReleaseFixture = relative => {
      assert.match(relative, /^server\/(?:core\/HogReleaseMetadata\.js|release-files\/part-[0-9]+\.js)$/);
      let value;
      vm.runInNewContext(fs.readFileSync(path.join(dist, relative), 'utf8'), { HogReleaseProbe: result => { value = JSON.parse(JSON.stringify(result)); } });
      value.version = targetVersion; value.buildNumber = targetBuild;
      vm.runInContext('HogReleaseProbe(' + JSON.stringify(value) + ');', context);
    };
    context.listReleaseFiles = directory => {
      const folder = path.resolve(dist, directory);
      assert(folder === dist || folder.startsWith(dist + path.sep));
      return fs.readdirSync(folder, { withFileTypes: true }).map(entry => entry.name + (entry.isDirectory() ? '/' : ''))
        .filter(name => (directory === '.' ? name : directory + '/' + name) !== missing);
    };
    vm.runInContext(`KnuddelsServer.execute = function(file) { executeReleaseFixture(file); };
      KnuddelsServer.listFiles = function(directory) { return listReleaseFiles(directory); };
      KnuddelsServer.getAppAccess = function() { return { getOwnInstance: function() { return { getRootInstance: function() { return {
        updateAppFiles: function() { recordFileCheck(); return ['server/core/HogReleaseMetadata.js']; },
        invalidateClientCache: function() { recordCache(); },
        updateApp: function() { recordUpdate(); return 3; }
      }; } }; } }; };`, context);
    const request = () => runner.appInstance.chatCommands.update(user);
    request(); assert.equal(updates.length, 0);
    targetVersion = '1.1'; missing = 'server/core/HogAppUpdate.js'; request(); assert.equal(updates.length, 0);
    missing = ''; request(); assert.equal(updates.length, 1, JSON.stringify({ messages, errors, fileChecks, cacheChecks }));
    const before = fileChecks; request(); assert.equal(fileChecks, before); assert.equal(updates.length, 1); assert.equal(cacheChecks, 1);
    assert.equal(vm.runInContext('HOG.version', context), '1.0'); assert.equal(vm.runInContext('HOG.buildNumber', context), 1);
    assert.equal(vm.runInContext('HogReleaseProbe', context), null); assert.deepEqual(errors, []);
  } finally { runner.shutdown(); recycleBuild(temporary); }
});
