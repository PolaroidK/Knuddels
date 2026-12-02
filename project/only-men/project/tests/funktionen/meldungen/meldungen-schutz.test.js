// Stufe 3: Meldungen bleiben vertraulich, nur Berechtigte bearbeiten sie, und gültige Meldungen gehen nicht verloren.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHarness, assembled } = require('../../hilfen/plattform');

test('die meldende Person wird weder gespeichert noch übertragen; nur Channelinhaber und AppManager sehen und erledigen Meldungen', () => {
  const h = createHarness(), reporter = h.user(1), visitor = h.user(2), owner = h.user(3, { owner: true });
  for (const user of [reporter, visitor]) h.seedProfile(user);
  h.appPersistence.setObject(h.OM.config.reportsKey, [{ id: 'alt', createdAt: h.context.Date.now(), subject: 'Person', reason: 'Altbestand', status: 'Neu', reporter: 'Geheim' }]);
  h.start();
  h.receive(reporter, 'submitReport', { subject: 'Person', reason: 'Vertrauliche Beschreibung' });
  assert.equal(h.reports().length, 2);
  assert.ok(!JSON.stringify(h.appPersistence.getObject(h.OM.config.reportsKey)).includes('Nutzer1'));

  h.app.chatCommands.om(visitor);
  h.receive(visitor, 'refreshAdministrationReports', { status: 'Alle' });
  h.receive(visitor, 'completeAdministrationReport', { id: 'alt' });
  assert.ok(!JSON.stringify(h.events).includes('Vertrauliche Beschreibung'), 'Ohne Recht wird kein Meldungsinhalt übertragen.');
  assert.equal(h.reports().find(report => report.id === 'alt').status, 'Neu');

  h.app.chatCommands.om(owner);
  h.receive(owner, 'refreshAdministrationReports', { status: 'Alle' });
  const packets = h.events.filter(event => event.type === 'administrationReportsUpdated');
  assert.equal(assembled(packets, 'reports').length, 2);
  assert.ok(!/Geheim|Nutzer1/.test(JSON.stringify(packets)), 'Die meldende Person wird nie übertragen.');
  h.receive(owner, 'completeAdministrationReport', { id: 'alt' });
  assert.equal(h.reports().find(report => report.id === 'alt').status, 'Erledigt');
});

test('Eingabegrenzen gelten, 100 gültige Meldungen bleiben vollständig und eine abgebrochene Speicherung erhält den Bestand', () => {
  const h = createHarness();
  h.start();
  for (const [subject, reason, stored] of [['s'.repeat(49), 'Grund', false], ['Person', 'r'.repeat(501), false], ['s'.repeat(48), 'r'.repeat(500), true]]) {
    const user = h.user(h.users.length + 1); h.seedProfile(user);
    const before = h.reports().length;
    h.receive(user, 'submitReport', { subject, reason });
    assert.equal(h.reports().length, before + (stored ? 1 : 0), `${subject.length}/${reason.length} Zeichen`);
  }
  while (h.reports().length < 100) {
    const user = h.user(h.users.length + 1); h.seedProfile(user);
    h.receive(user, 'submitReport', { subject: '\\'.repeat(48), reason: '\\'.repeat(500) });
  }
  assert.equal(h.rejectedWrites.length, 0, 'JSON-Escaping überschreitet die Persistenzgrenze nicht.');

  const original = h.reports(), index = h.appPersistence.getObject(h.OM.config.reportsKey), save = h.appPersistence.setObject;
  h.appPersistence.setObject = (key, value) => { if (key === h.OM.config.reportsKey) throw new Error('Simulierter Indexfehler'); save(key, value); };
  assert.throws(() => h.OM.repository.createReportRepository().saveReports([{ id: 'neu' }]), /Indexfehler/);
  h.appPersistence.setObject = save;
  assert.deepEqual(h.reports(), original);
  assert.deepEqual(h.appPersistence.getObject(h.OM.config.reportsKey), index);
});

test('Altmeldungen werden übernommen und nach Ablauf der Aufbewahrung gelöscht', () => {
  const h = createHarness();
  const legacy = [{ id: 'alt1', createdAt: h.context.Date.now(), subject: 'Person', reason: 'Bestehende Meldung', status: 'Neu' }];
  h.appPersistence.setObject(h.OM.config.reportsKey, legacy);
  h.start();
  assert.equal(JSON.stringify(h.reports()), JSON.stringify(legacy), 'Die Migration erhält bestehende Meldungen.');
  h.advance(31 * 24 * 60 * 60 * 1000);
  assert.equal(h.reports().length, 0);
});
