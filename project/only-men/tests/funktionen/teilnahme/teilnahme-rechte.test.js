// Stufe 3: Zugang nur für altersverifizierte volljährige Männer und Aktivierung erst nach Einwilligung.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHarness } = require('../../hilfen/plattform');

test('Minderjährige, Unverifizierte und Nicht-Männer werden abgewiesen und lösen weder Ansicht noch Speicherung aus', () => {
  const h = createHarness();
  h.start();
  for (const [options, allowed] of [[{ age: 17 }, false], [{ verified: false }, false], [{ gender: 'female' }, false], [{ age: 18 }, true]]) {
    const user = h.user(h.users.length + 1, options);
    assert.equal(h.app.mayJoinChannel(user).allowed, allowed, JSON.stringify(options));
    if (allowed) continue;
    for (const type of ['acceptPrivacy', 'saveProfile', 'openLounge', 'showInterest']) h.receive(user, type, { status: 'Lust auf Nachrichten', targetId: 1 });
    assert.equal(Object.keys(user.getPersistence().values).length, 0, 'Abgewiesene erhalten keine gespeicherten Daten.');
    assert.equal(h.lastView(user), undefined, 'Abgewiesene erhalten keine Ansicht.');
  }
});

test('ohne Einwilligung öffnet jeder Zugriff nur die Aktivierung, und diese erhält keine fremden Anzeigen', () => {
  const h = createHarness(), active = h.user(1), pending = h.user(2);
  h.seedProfile(active); h.start();
  h.receive(pending, 'openLounge');
  assert.match(h.lastView(pending).html.path, /consent/);
  h.receive(active, 'saveProfile', { about: 'Sichtbarer Profiltext', status: 'Lust auf Nachrichten' });
  h.receive(pending, 'refreshProfiles');
  assert.ok(!JSON.stringify(h.events.filter(event => event.owner === 2)).includes('Sichtbarer Profiltext'));
  assert.equal(h.appPersistence.getObject(h.OM.config.presenceKey).some(entry => entry.userId === 2), false);
});
