// Echte HOG-Komposition und Dateien; native Updateaktionen bleiben innerhalb der Simulation.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { AREA_ROOT: root, BUILD_ROOT: build, EMULATOR_ROOT } = require('../../tools/areaPaths');
// Gemeinsame Emulator-Laufzeit aus dem Bereich emulator desselben Repositories.
const { AppRunner } = require(path.join(EMULATOR_ROOT, 'runtime', 'appRunner'));
const { removeBuild } = require('../../tools/removeBuild');
const dist = path.join(build, 'dist');

test('HOG-AppRunner: Versionstor, vollständiges echtes Inventar und unveränderter Prozessstand', () => {
  fs.mkdirSync(build, { recursive: true });
  const temporary = fs.mkdtempSync(path.join(build, 'hog-update-integration-'));
  // Laufender Stand ist die gebaute aktuelle Version; Ziele werden relativ dazu simuliert, damit der Test
  // nicht an eine bestimmte Produktversion gebunden ist.
  const appVersion = /^appVersion\s*=\s*(\S+)/m.exec(fs.readFileSync(path.join(dist, 'app.config'), 'utf8'))[1];
  const [major, minor] = appVersion.split('.').map(Number), nextVersion = major + '.' + (minor + 1);
  const runner = new AppRunner(dist, { appName: 'HOG', appVersion, channelName: 'Hall of Games' }, { persistenceRoot: temporary });
  const errors = [], updates = [], messages = [];
  let targetVersion = appVersion, targetBuild = 0, missing = '', fileChecks = 0, cacheChecks = 0;
  runner.setEventHandler(new Proxy({}, { get: (_, event) => (...args) => {
    if (event === 'onLog' && args[0] === 'error') errors.push(args[1]);
    if (event === 'onPrivateMessage') messages.push(args[2]);
  } }));
  try {
    runner.start(); runner.userJoin('BeispielManager', 'Male', 30, {}, 'Browser', true);
    const user = runner.onlineUsers.get('BeispielManager'), context = runner.vmContext;
    const runningBuild = vm.runInContext('HOG.buildNumber', context);
    assert.equal(vm.runInContext('HOG.version', context), appVersion); targetBuild = runningBuild + 1;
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
    targetVersion = nextVersion; missing = 'server/core/HogAppUpdate.js'; request(); assert.equal(updates.length, 0);
    missing = ''; request(); assert.equal(updates.length, 1, JSON.stringify({ messages, errors, fileChecks, cacheChecks }));
    const before = fileChecks; request(); assert.equal(fileChecks, before); assert.equal(updates.length, 1); assert.equal(cacheChecks, 1);
    assert.equal(vm.runInContext('HOG.version', context), appVersion); assert.equal(vm.runInContext('HOG.buildNumber', context), runningBuild);
    assert.equal(vm.runInContext('HogReleaseProbe', context), null); assert.deepEqual(errors, []);
  } finally { runner.shutdown(); removeBuild(temporary); }
});
