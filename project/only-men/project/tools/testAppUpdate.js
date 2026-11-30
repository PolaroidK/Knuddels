// Gegenproben zum Versionsvertrag: keine Neustarts allein durch Dateien oder Buildnummern.
const assert = require('node:assert/strict');
const { createHarness } = require('./platformAudit/KnuddelsBoundaryHarness');
let checks = 0;
function setup() {
  const h = createHarness(), manager = h.user(1, { manager: true });
  h.start();
  return { h, manager, request: () => h.app.chatCommands.update(manager) };
}
function next(h, version = h.nextVersion) { h.targetRelease.version = version; h.targetRelease.buildNumber = h.OM.buildNumber + 1; }
function blocked(change) {
  const { h, manager, request } = setup();
  next(h); change(h); request();
  assert.equal(h.updates.length, 0); assert.match(manager.messages.at(-1), /Kein Neustart/);
  assert.equal(h.context.OnlyMenReleaseProbe, null); checks++;
}
for (const changedFiles of [[], ['main.js'], ['www/styles/only-men-theme.css']]) {
  const { h, manager, request } = setup();
  h.changedAppFiles.push(...changedFiles); h.targetRelease.buildNumber += 10; request();
  assert.equal(h.updates.length, 0); assert.equal(h.cacheInvalidations.length, 0);
  assert.match(manager.messages.at(-1), /unverändert/); checks++;
}
{
  const { h, manager, request } = setup(), config = h.OM.config, active = h.OM.version, activeBuild = h.OM.buildNumber;
  const prior = () => { throw new Error('Vorherige Probe darf nicht aufgerufen werden.'); };
  h.context.OnlyMenReleaseProbe = prior; next(h); h.changedAppFiles.push('main.js'); request();
  assert.equal(h.updates.length, 1); assert.equal(h.cacheInvalidations.length, 1);
  assert(manager.messages.at(-1).includes(h.nextVersion + ' / Build ' + (activeBuild + 1) + ' angefordert'));
  assert.equal(h.OM.version, active); assert.equal(h.OM.buildNumber, activeBuild); assert.equal(h.OM.config, config);
  assert.equal(h.context.OnlyMenReleaseProbe, prior);
  const fileChecks = h.fileChecks.length; request();
  assert.equal(h.updates.length, 1); assert.equal(h.fileChecks.length, fileChecks); checks++;
}
for (const version of ['1.0.0', '0.1', '01.1', '1.01', '1.1x', '1.1\n', '', null]) {
  blocked(h => { h.targetRelease.version = version; });
}
for (const number of [0, -1, 1, 1.5, '2', null, 9007199254740992]) {
  blocked(h => { h.targetRelease.buildNumber = number; });
}
blocked(h => { h.targetRelease.schema = 2; });
blocked(h => { h.targetRelease.files = []; });
blocked(h => { h.targetRelease.files.push(h.targetRelease.files[0]); });
blocked(h => { h.targetRelease.files.push('server/../secret.js'); });
blocked(h => { h.targetRelease.files = ['main.js']; });
blocked(h => { h.missingAppFiles.add('server/core/OnlyMenApplication.js'); });
{
  const { h, manager } = setup();
  h.OM.version = '1.1'; h.OM.buildNumber = 2; next(h, '1.10');
  h.OM.service.createAppUpdateService().request(manager);
  assert.equal(h.updates.length, 1, '1.10 bleibt von 1.1 verschieden.'); checks++;
}
{
  const { h, manager, request } = setup(); next(h);
  const execute = h.context.KnuddelsServer.execute;
  h.context.KnuddelsServer.execute = () => { throw new Error('Probe fehlt.'); };
  request(); assert.equal(h.updates.length, 0); assert.equal(h.context.OnlyMenReleaseProbe, null);
  h.context.KnuddelsServer.execute = execute; request();
  assert.equal(h.updates.length, 1, 'Korrigierte Probe funktioniert auch ohne erneute Dateidifferenz.'); checks++;
}
{
  const { h, manager, request } = setup(); next(h);
  h.context.KnuddelsServer.execute = () => { h.context.OnlyMenReleaseProbe(h.targetRelease); throw new Error('Unvollständige Probe.'); };
  request(); assert.equal(h.updates.length, 0); assert.equal(h.context.OnlyMenReleaseProbe, null); checks++;
}
{
  const { h, request } = setup(); next(h);
  const access = h.context.KnuddelsServer.getAppAccess;
  let fail = true;
  h.context.KnuddelsServer.getAppAccess = () => {
    const instance = access().getOwnInstance(), root = instance.getRootInstance();
    const update = root.updateApp;
    root.updateApp = () => { if (fail) throw new Error('Warteschlange nicht verfügbar.'); return update(); };
    return { getOwnInstance: () => ({ getRootInstance: () => root }) };
  };
  request(); assert.equal(h.updates.length, 0);
  fail = false; request(); assert.equal(h.updates.length, 1); checks++;
}
{
  const { h, request } = setup(); next(h);
  h.context.KnuddelsServer.getAppAccess = () => ({ getOwnInstance: () => ({ getRootInstance: () => ({
    updateAppFiles() { throw new Error('Dateiabgleich fehlt.'); }
  }) }) });
  request(); assert.equal(h.updates.length, 0); checks++;
}
{
  const { h, manager, request } = setup(); next(h);
  manager.isAppManager = () => false; request();
  assert.equal(h.fileChecks.length, 0); assert.equal(h.updates.length, 0);
  manager.isAppManager = () => true;
  h.OM.service.createAppUpdateService(null, { isSending: () => true }).request(manager);
  assert.equal(h.fileChecks.length, 0);
  h.app.onPrepareShutdown(); request(); assert.equal(h.fileChecks.length, 0); checks++;
}
console.log('Versionsgesteuerte Updates:', checks, 'Gegenproben bestanden.');
