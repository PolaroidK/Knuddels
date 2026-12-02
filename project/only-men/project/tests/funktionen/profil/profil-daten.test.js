// Stufe 3: Profildaten werden serverseitig begrenzt, nur vom Absender geändert und vollständig gelöscht.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createHarness, ROOT } = require('../../hilfen/plattform');

test('Felder werden serverseitig begrenzt; fremde Profile und gesperrte Wörter bleiben unberührt', () => {
  const h = createHarness(), user = h.user(1), other = h.user(2);
  h.appPersistence.setObject(h.OM.config.blockedWordsKey, ['verboten']);
  h.seedProfile(user); h.seedProfile(other); h.start();
  h.receive(user, 'saveProfile', { userId: 2, alias: '<x>°'.repeat(20), about: 'a'.repeat(500), tags: ['Fremd', 'Bär', 'Bär'],
    customTags: ['eins', 'zwei', 'drei', 'vier'], ageMin: -5, ageMax: 200, showPhoto: 'true', vibe: 'ungültig' });
  const own = user.getPersistence().getObject(h.OM.config.profileKey);
  assert.deepEqual([own.alias.length, own.about.length, own.tags.length, own.customTags.length, own.ageMin, own.ageMax, own.showPhoto],
    [20, 240, 1, 3, 18, 99, false]);
  assert.equal(other.getPersistence().getObject(h.OM.config.profileKey).alias, '', 'Eine fremde userId ändert kein fremdes Profil.');
  h.receive(user, 'saveProfile', { alias: 'v e r b 0 t e n', status: 'Nur schauen' });
  assert.notEqual(user.getPersistence().getObject(h.OM.config.profileKey).alias, 'v e r b 0 t e n', 'Gesperrte Wörter werden nicht gespeichert.');
});

test('Speichern erhält die Einwilligung; eine veraltete Datenschutzfassung verlangt eine neue und blendet die Anzeige aus', () => {
  const h = createHarness(), user = h.user(1), stale = h.user(2);
  h.seedProfile(user); h.seedProfile(stale, { privacyNoticeVersion: 'alt' }); h.start();
  const acceptedAt = user.getPersistence().getObject(h.OM.config.profileKey).privacyAcceptedAt;
  h.receive(user, 'saveProfile', { status: 'Lust auf Nachrichten', hasAcceptedPrivacy: false });
  assert.equal(user.getPersistence().getObject(h.OM.config.profileKey).privacyAcceptedAt, acceptedAt);
  assert.deepEqual(h.appPersistence.getObject(h.OM.config.presenceKey).map(entry => entry.userId), [1]);
  h.receive(stale, 'saveProfile', { status: 'Lust auf Nachrichten', hasAcceptedPrivacy: true });
  assert.equal(stale.getPersistence().getObject(h.OM.config.profileKey).privacyNoticeVersion, 'alt', 'Speichern ersetzt keine Einwilligung.');
  assert.deepEqual(h.appPersistence.getObject(h.OM.config.presenceKey).map(entry => entry.userId), [1]);
});

test('Accountlöschung entfernt eigene Daten, Präsenz und Bezüge in fremden Daten', () => {
  const h = createHarness(), user = h.user(1), other = h.user(2);
  h.seedProfile(user); h.seedProfile(other); h.start();
  other.getPersistence().setObject(h.OM.config.interestKey, [{ targetId: 1 }, { targetId: 3 }]);
  other.getPersistence().setObject(h.OM.config.momentPairCooldownKey, { 1: 123, 3: 456 });
  user.getPersistence().setNumber(h.OM.config.reportCooldownKey, 123);
  h.appPersistence.setObject(h.OM.config.reportsKey, [{ id: 'r1', createdAt: h.context.Date.now(), reason: 'Meldung', handledBy: 'Nutzer1', handledById: 1 }]);
  h.setOnline([other]); h.app.onUserDeleted(1, user.getPersistence());
  assert.equal(Object.keys(user.getPersistence().values).length, 0);
  assert.deepEqual(other.getPersistence().getObject(h.OM.config.interestKey), [{ targetId: 3 }]);
  assert.deepEqual(other.getPersistence().getObject(h.OM.config.momentPairCooldownKey), { 3: 456 });
  assert.ok(!h.appPersistence.getObject(h.OM.config.presenceKey).some(entry => entry.userId === 1));
  assert.equal(h.reports()[0].handledBy, undefined);
});

test('Profillöschung im Client verlangt eine eigene Bestätigung und sendet genau einmal', () => {
  const elements = {}, calls = [], keys = {};
  const renderer = { render() {}, setDeleting() {}, editorData: () => ({}), setSaving() {}, setPreferencesOpening() {}, notice() {} };
  const window = { OnlyMenProfileState: { create: () => ({ current: () => ({}), profileData: data => data }) }, OnlyMenProfileRenderer: { create: () => renderer } };
  const document = {
    getElementById: id => (elements[id] = elements[id] || { hidden: id === 'deleteConfirmation', focus() {} }),
    addEventListener: (type, callback) => { keys[type] = callback; },
  };
  const context = vm.createContext({ window, document, Client: { pageData: {}, addEventListener() {}, sendEvent: type => calls.push(type) } });
  for (const file of ['only-men-profile-deletion.js', 'only-men-profile-controller.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'project/src/client/app', file), 'utf8'), context);
  }
  elements.deleteProfile.onclick(); assert.equal(elements.deleteConfirmation.hidden, false);
  elements.cancelDeleteProfile.onclick();
  elements.deleteProfile.onclick(); keys.keydown({ key: 'Escape', stopImmediatePropagation() {}, preventDefault() {} });
  assert.deepEqual(calls, [], 'Abbrechen und Escape löschen nichts.');
  elements.deleteProfile.onclick(); elements.confirmDeleteProfile.onclick(); elements.confirmDeleteProfile.onclick();
  assert.deepEqual(calls, ['deleteProfile']);
});
