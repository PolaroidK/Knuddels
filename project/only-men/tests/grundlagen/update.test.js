// Stufe 1: OnlyMen-eigene Updateverträge über das gemeinsame Versionstor hinaus
// (ungültige Zielmetadaten, Wiederholung nach Fehlern, Rechte, laufender Newsletter, Shutdown).
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHarness } = require('../hilfen/plattform');

function setup() {
  const h = createHarness(), manager = h.user(1, { manager: true });
  h.start();
  h.targetRelease.version = h.nextVersion; h.targetRelease.buildNumber = h.OM.buildNumber + 1;
  return { h, manager, request: () => h.app.chatCommands.update(manager) };
}

test('ungültige Zielmetadaten oder fehlende Dateien geben keinen Neustart frei; 1.10 bleibt von 1.1 verschieden', () => {
  const cases = [
    ...['1.0.0', '0.1', '01.1', '1.01', '1.1x', '1.1\n', '', null].map(version => h => { h.targetRelease.version = version; }),
    ...[0, -1, 1, 1.5, '2', null, 9007199254740992].map(number => h => { h.targetRelease.buildNumber = number; }),
    h => { h.targetRelease.schema = 2; },
    h => { h.targetRelease.files = []; },
    h => { h.targetRelease.files.push(h.targetRelease.files[0]); },
    h => { h.targetRelease.files.push('server/../secret.js'); },
    h => { h.targetRelease.files = ['main.js']; },
    h => { h.missingAppFiles.add('server/core/OnlyMenApplication.js'); },
  ];
  for (const mutate of cases) {
    const { h, manager, request } = setup();
    mutate(h); request();
    assert.equal(h.updates.length, 0, String(mutate));
    assert.match(manager.messages.at(-1), /Kein Neustart/);
    assert.equal(h.context.OnlyMenReleaseProbe, null, 'Die temporäre Probe ist zurückgesetzt.');
  }
  const { h, manager } = setup();
  h.OM.version = '1.1'; h.OM.buildNumber = 2; h.targetRelease.version = '1.10'; h.targetRelease.buildNumber = 3;
  h.OM.service.createAppUpdateService().request(manager);
  assert.equal(h.updates.length, 1);
});

test('Fehler vor der Anforderung erlauben einen korrigierten Versuch', () => {
  {
    const { h, request } = setup(), execute = h.context.KnuddelsServer.execute;
    h.context.KnuddelsServer.execute = () => { h.context.OnlyMenReleaseProbe(h.targetRelease); throw new Error('Unvollständige Probe.'); };
    request(); assert.equal(h.updates.length, 0); assert.equal(h.context.OnlyMenReleaseProbe, null);
    h.context.KnuddelsServer.execute = execute; request();
    assert.equal(h.updates.length, 1, 'Korrigierte Probe funktioniert auch ohne erneute Dateidifferenz.');
  }
  {
    const { h, request } = setup(), access = h.context.KnuddelsServer.getAppAccess;
    let fail = true;
    h.context.KnuddelsServer.getAppAccess = () => {
      const root = access().getOwnInstance().getRootInstance(), update = root.updateApp;
      root.updateApp = () => { if (fail) throw new Error('Warteschlange nicht verfügbar.'); return update(); };
      return { getOwnInstance: () => ({ getRootInstance: () => root }) };
    };
    request(); assert.equal(h.updates.length, 0);
    fail = false; request(); assert.equal(h.updates.length, 1);
  }
});

test('ohne AppManager-Recht, bei laufendem Newsletter und nach Shutdown-Vorbereitung findet kein Dateiabgleich statt', () => {
  const { h, manager, request } = setup();
  manager.isAppManager = () => false; request();
  assert.equal(h.fileChecks.length, 0);
  manager.isAppManager = () => true;

  const subscriber = h.user(2); h.seedProfile(subscriber);
  h.receive(subscriber, 'saveNewsletterPreferences', { topics: ['channel'] });
  h.app.chatCommands.om(manager);
  h.receive(manager, 'saveNewsletterDraft', { topic: 'channel', subject: 'Neuigkeiten', text: 'Hallo {Nick}' });
  let finish;
  const original = h.context.KnuddelsServer.getUserAccess;
  h.context.KnuddelsServer.getUserAccess = () => Object.assign(original(), { eachAccessibleUser(callback, parameters) { finish = parameters.onEnd; } });
  h.receive(manager, 'sendNewsletter', { topic: 'channel', subject: 'Neuigkeiten', text: 'Hallo {Nick}', confirmed: true });
  h.changedAppFiles.push('main.js'); request();
  assert.equal(h.updates.length, 0, 'Ein laufender Newsletter verhindert einen App-Neustart.');
  finish(); request();
  assert.equal(h.updates.length, 1, 'Nach dem Versand ist das Update wieder möglich.');

  const stopped = setup();
  stopped.h.app.onPrepareShutdown(); stopped.request();
  assert.equal(stopped.h.fileChecks.length, 0);
});
