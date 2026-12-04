// Stufe 3: Newsletter und öffentliche Begrüßungen erreichen nur Personen, die ausdrücklich zugestimmt haben.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHarness } = require('../../hilfen/plattform');

function setup() {
  const h = createHarness(), manager = h.user(1, { manager: true });
  h.seedProfile(manager); h.start(); h.app.chatCommands.om(manager);
  const act = (type, data = {}) => h.receive(manager, type, type === 'sendNewsletter'
    ? Object.assign({}, (h.appPersistence.getObject('onlyMenNewsletterV1', {}).drafts || {})[data.topic], data) : data);
  return { h, act };
}

test('Newsletter gehen nur nach Bestätigung an ausdrückliche Themenabos; Widerruf und Löschung beenden das Abo sofort', () => {
  const { h, act } = setup(), online = h.user(2), offline = h.user(3, { online: false }), other = h.user(4);
  for (const person of [online, offline, other]) h.seedProfile(person);
  h.receive(online, 'refreshNewsletterPreferences');
  assert.deepEqual(h.events.at(-1).data.selected, [], 'Besucher werden nicht automatisch angemeldet.');
  for (const [person, topic] of [[online, 'app'], [offline, 'app'], [other, 'channel']]) h.receive(person, 'saveNewsletterPreferences', { topics: [topic] });
  act('saveNewsletterDraft', { topic: 'app', subject: 'Hallo {Nick}', text: 'Neuigkeiten. {Datenschutz}' });
  act('sendNewsletter', { topic: 'app' });
  assert.equal(online.messages.length, 0, 'Ohne Bestätigung keine Aussendung.');
  act('sendNewsletter', { topic: 'app', confirmed: true });
  assert.deepEqual([online.messages.length, offline.postMessages.length, other.messages.length], [1, 1, 0]);

  h.receive(online, 'saveNewsletterPreferences', { topics: [] });
  assert.equal(online.getPersistence().getObject('onlyMenNewsletterSubscriptionV1', null), null);
  h.receive(offline, 'deleteProfile');
  assert.equal(offline.getPersistence().getObject('onlyMenNewsletterSubscriptionV1', null), null);
  h.app.onUserDeleted(other.getUserId(), other.getPersistence());
  assert.equal(other.getPersistence().getObject('onlyMenNewsletterSubscriptionV1', null), null);

  // Ein Widerruf während eines laufenden Versands wird noch beachtet.
  h.receive(online, 'saveNewsletterPreferences', { topics: ['app'] });
  let deliver, parameters;
  const original = h.context.KnuddelsServer.getUserAccess;
  h.context.KnuddelsServer.getUserAccess = () => Object.assign(original(), { eachAccessibleUser(callback, options) { deliver = callback; parameters = options; } });
  h.advance(60000); act('sendNewsletter', { topic: 'app', confirmed: true });
  h.receive(online, 'saveNewsletterPreferences', { topics: [] });
  deliver(online); parameters.onEnd();
  assert.equal(online.messages.length, 1);
});

test('Begrüßungen sind standardmäßig aus und erreichen nur Personen mit Einwilligung und erlaubten Momenten', () => {
  const { h, act } = setup();
  const first = h.user(2); h.seedProfile(first); h.app.onUserJoined(first);
  assert.equal(h.publicMessages.length, 0);
  act('saveGreetingSettings', { enabled: true });
  const withoutConsent = h.user(3); h.app.onUserJoined(withoutConsent);
  const quiet = h.user(4); h.seedProfile(quiet, { allowMoments: false }); h.app.onUserJoined(quiet);
  assert.equal(h.publicMessages.length, 0);
  const welcome = h.user(5); h.seedProfile(welcome); h.app.onUserJoined(welcome);
  assert.equal(h.publicMessages.length, 1);
  assert.match(h.publicMessages[0].message, /Nutzer5/);
});
