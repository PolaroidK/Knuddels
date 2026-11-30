// Fachliche Gegenproben für öffentliche Begrüßungen und freiwillige Newsletter.
const assert = require('node:assert/strict');
const { createHarness } = require('./platformAudit/KnuddelsBoundaryHarness');
function setup() {
  const h = createHarness(), manager = h.user(1, { manager: true });
  h.seedProfile(manager); h.start(); h.app.chatCommands.om(manager);
  return { h, manager, act: (type, data = {}) => h.receive(manager, type, type === 'sendNewsletter' ? Object.assign({}, (h.appPersistence.getObject('onlyMenNewsletterV1', {}).drafts || {})[data.topic], data) : data) };
}
{
  const { h, act } = setup(), first = h.user(2); h.seedProfile(first);
  h.app.onUserJoined(first); assert.equal(h.publicMessages.length, 0, 'Begrüßungen sind standardmäßig ausgeschaltet');
  act('saveGreetingSettings', { enabled: true });
  for (const [key, time] of [['night', '2026-11-04T03:00:00Z'], ['morning', '2026-11-04T05:00:00Z'], ['day', '2026-11-04T12:00:00Z'], ['evening', '2026-11-04T18:00:00Z']]) {
    act('saveBotText', { key, variants: [key + ' {Nick}', '', ''] });
    h.advance(Date.parse(time) - h.context.Date.now());
    const person = h.user(h.users.length + 1); h.seedProfile(person); h.app.onUserJoined(person);
    assert.equal(h.publicMessages.at(-1).message, key + ' ' + person.getNick());
    const count = h.publicMessages.length; h.app.onUserLeft(person); h.app.onUserJoined(person);
    assert.equal(h.publicMessages.length, count, 'Sofortiger Wiedereintritt löst keine weitere Begrüßung aus');
  }
  const noConsent = h.user(30); h.app.onUserJoined(noConsent); assert.equal(h.publicMessages.length, 4);
  act('saveGreetingSettings', { enabled: false });
  const paused = h.user(31); h.seedProfile(paused); h.app.onUserJoined(paused); assert.equal(h.publicMessages.length, 4);
  act('saveBotText', { key: 'interest', variants: ['{Unbekannt}', '', ''] });
  assert.equal(h.appPersistence.getObject('onlyMenBotTextsV1').templates.interest, undefined, 'Unbekannte Platzhalter werden nicht gespeichert');
  act('saveGreetingSettings', { enabled: true });
  h.advance(Date.parse('2027-07-01T03:30:00Z') - h.context.Date.now());
  const summer = h.user(40); h.seedProfile(summer); h.app.onUserJoined(summer);
  assert.equal(h.publicMessages.at(-1).message, 'morning Nutzer40', 'Berliner Sommerzeit wird unabhängig von der Serverzeitzone berücksichtigt');
  h.advance(30000);
  const quiet = h.user(41); h.seedProfile(quiet, { allowMoments: false }); h.app.onUserJoined(quiet);
  assert.equal(h.publicMessages.length, 5, 'Wer keine öffentlichen Momente erhalten möchte, wird auch nicht öffentlich begrüßt');
}
{
  const { h, act } = setup(), online = h.user(2), offline = h.user(3, { online: false }), other = h.user(4);
  for (const person of [online, offline, other]) h.seedProfile(person);
  h.receive(online, 'refreshNewsletterPreferences');
  assert.deepEqual(h.events.at(-1).data.selected, [], 'Besucher werden nicht automatisch angemeldet');
  h.receive(online, 'saveNewsletterPreferences', { topics: ['app'] });
  h.receive(offline, 'saveNewsletterPreferences', { topics: ['app'] });
  h.receive(other, 'saveNewsletterPreferences', { topics: ['channel'] });
  act('saveNewsletterDraft', { topic: 'app', subject: 'Hallo {Nick}', text: 'Neuigkeiten bei {Channel}. {Datenschutz}' });
  act('sendNewsletter', { topic: 'app' }); assert.equal(online.messages.length, 0, 'Ohne Bestätigung keine Aussendung');
  act('sendNewsletter', { topic: 'app', confirmed: true });
  assert.equal(online.messages.length, 1); assert.match(online.messages[0], /Hallo Nutzer2/);
  assert.equal(offline.postMessages.length, 1); assert.equal(offline.messages.length, 0);
  assert.equal(other.messages.length, 0, 'Themenabos werden getrennt behandelt');
  let record = h.appPersistence.getObject('onlyMenNewsletterV1').history.at(-1);
  assert.equal(record.sent, 2); assert.equal(record.privateCount, 1); assert.equal(record.postCount, 1);
  act('sendNewsletter', { topic: 'app', confirmed: true }); assert.equal(online.messages.length, 1, 'Doppelte Anfragen werden innerhalb einer Minute unterdrückt');
  h.receive(online, 'saveNewsletterPreferences', { topics: [] });
  assert.equal(online.getPersistence().getObject('onlyMenNewsletterSubscriptionV1', null), null);
  h.advance(60000); act('sendNewsletter', { topic: 'app', confirmed: true });
  assert.equal(online.messages.length, 1); assert.equal(offline.postMessages.length, 2);
  h.receive(offline, 'deleteProfile'); assert.equal(offline.getPersistence().getObject('onlyMenNewsletterSubscriptionV1', null), null);
  h.receive(other, 'saveNewsletterPreferences', { topics: ['unbekannt'] });
  assert.deepEqual(other.getPersistence().getObject('onlyMenNewsletterSubscriptionV1').topics, ['channel']);
  h.app.onUserDeleted(other.getUserId(), other.getPersistence());
  assert.equal(other.getPersistence().getObject('onlyMenNewsletterSubscriptionV1', null), null);
}
{
  const { h, manager, act } = setup(), person = h.user(2); h.seedProfile(person);
  h.receive(person, 'saveNewsletterPreferences', { topics: ['channel'] });
  act('saveNewsletterDraft', { topic: 'channel', subject: 'Neuigkeiten', text: 'Hallo {Nick}' });
  let callback, parameters;
  const original = h.context.KnuddelsServer.getUserAccess;
  h.context.KnuddelsServer.getUserAccess = () => Object.assign(original(), { eachAccessibleUser(cb, params) { callback = cb; parameters = params; } });
  act('sendNewsletter', { topic: 'channel', confirmed: true });
  h.targetRelease.version = h.nextVersion; h.targetRelease.buildNumber = h.OM.buildNumber + 1;
  h.changedAppFiles.push('main.js'); h.app.chatCommands.update(manager);
  assert.equal(h.updates.length, 0, 'Ein laufender Newsletter verhindert einen App-Neustart');
  h.receive(person, 'saveNewsletterPreferences', { topics: [] }); callback(person);
  assert.equal(person.messages.length, 0, 'Ein Widerruf wird noch während eines laufenden Versands beachtet');
  parameters.onEnd(); h.app.chatCommands.update(manager); assert.equal(h.updates.length, 1);
  h.advance(60000); h.receive(person, 'saveNewsletterPreferences', { topics: ['channel'] });
  act('sendNewsletter', { topic: 'channel', confirmed: true }); manager.isAppManager = () => false;
  assert.equal(callback(person), false); parameters.onEnd();
  assert.equal(h.appPersistence.getObject('onlyMenNewsletterV1').history.at(-1).status, 'Berechtigung verloren');
}
{
  const { h, act } = setup(), person = h.user(2); h.seedProfile(person);
  h.receive(person, 'saveNewsletterPreferences', { topics: ['app'] });
  person.sendPrivateMessage = () => { throw new Error('Zustellung nicht verfügbar'); };
  act('saveNewsletterDraft', { topic: 'app', subject: 'Test', text: 'Eine Nachricht' });
  act('sendNewsletter', { topic: 'app', confirmed: true });
  assert.equal(h.appPersistence.getObject('onlyMenNewsletterV1').history.at(-1).failed, 1);
  const config = h.appPersistence.getObject('onlyMenNewsletterV1'); config.history.push({ id: 'offen', status: 'Versand läuft', sent: 0 }); h.appPersistence.setObject('onlyMenNewsletterV1', config);
  h.start(); assert.match(h.appPersistence.getObject('onlyMenNewsletterV1').history.at(-1).status, /unterbrochen/);
  for (const topic of ['app', 'channel']) act('saveNewsletterDraft', { topic, subject: '\\'.repeat(80), text: '\\'.repeat(1500) });
  act('refreshNewsletterAdministration'); assert.equal(h.rejectedEvents.length, 0, 'Newsletter-Daten bleiben auch mit JSON-Escaping unter dem Eventlimit');
}
{
  const { h, act } = setup();
  act('savePartnerAdvertising', { index: 0, channel: 'Partner', enabled: true, messages: ['Besuche {Channel}', '', '', ''] });
  act('savePartnerAdvertisingSettings', { enabled: true, intervalMinutes: 15 });
  h.setOnline([]); h.advance(15 * 60000); assert.equal(h.publicMessages.length, 0, 'Ein leerer Channel erhält keine automatische Werbung');
  h.setOnline([h.users[0]]); h.advance(60000); assert.equal(h.publicMessages.length, 1, 'Eine Person genügt bei der nächsten Minutenprüfung');
  act('sendPartnerAdvertising', {}); assert.equal(h.publicMessages.length, 1, 'Sofortversand braucht eine ausdrückliche Bestätigung');
  act('savePartnerAdvertising', { index: 0, channel: 'Partner', enabled: false, messages: ['Besuche {Channel}', '', '', ''] });
  h.advance(15 * 60000); assert.equal(h.publicMessages.length, 1);
  const partner = h.appPersistence.getObject('onlyMenPartnerAdvertisingV1').partners[0]; assert.equal(partner.channel, 'Partner'); assert(partner.messages[0]);
}
{
  const { h, manager, act } = setup();
  act('saveBotText', { key: 'updatePrepare', variants: ['Speichern! Update in {Sekunden} Sekunden.'] });
  act('saveBotText', { key: 'updateRestart', variants: ['OnlyMen startet neu.'] });
  const messages = [], root = { updateAppFiles: () => h.changedAppFiles.splice(0), invalidateClientCache() {}, updateApp: (message, logMessage) => { messages.push({ message, logMessage }); return 30; } };
  h.context.KnuddelsServer.getAppAccess = () => ({ getOwnInstance: () => ({ isRootInstance: () => true, getRootInstance: () => root }) });
  h.targetRelease.version = h.nextVersion; h.targetRelease.buildNumber = h.OM.buildNumber + 1;
  h.changedAppFiles.push('main.js'); h.app.chatCommands.update(manager);
  assert.equal(messages[0].message, 'OnlyMen startet neu.'); assert.match(messages[0].logMessage, /Nutzer1/);
  assert.equal(h.publicMessages[0].message, 'Speichern! Update in 30 Sekunden.');
  h.app.chatCommands.update(manager); assert.equal(messages.length, 1); assert.equal(h.publicMessages.length, 1);
}
{
  const { h, manager, act } = setup(), person = h.user(2); h.seedProfile(person);
  h.receive(person, 'saveNewsletterPreferences', { topics: ['app'] });
  act('saveNewsletterDraft', { topic: 'app', subject: 'Test', text: 'Eine Nachricht' });
  h.app.onEventReceived(manager, 'sendNewsletter', { topic: 'app', subject: 'Test', text: 'Eine Nachricht', confirmed: true }, {
    getAppContent: () => h.lastView(manager), sendEvent: () => { throw new Error('Fenster geschlossen'); }
  });
  assert.equal(person.messages.length, 1, 'Ein geschlossenes Fenster unterbricht einen bereits bestätigten Versand nicht');
  assert.equal(h.appPersistence.getObject('onlyMenNewsletterV1').history.at(-1).status, 'Abgeschlossen');
}
{
  const { h, manager, act } = setup(), person = h.user(2); h.seedProfile(person); h.app.onUserJoined(person);
  for (let index = 0; index < 30; index++) act('sendBotAnnouncement', { message: 'Hinweis ' + index, confirmed: true });
  h.app.chatCommands.mag(manager, person.getNick());
  assert.equal(h.publicMessages.length, 30, 'Hinweise und Momente teilen dasselbe öffentliche Versandbudget');
  assert.match(manager.messages.at(-1), /viele Momente/);
  h.advance(15000); h.app.chatCommands.mag(manager, person.getNick()); assert.equal(h.publicMessages.length, 31);
}
{
  const { h, act } = setup(); act('refreshBotTexts');
  for (const key of ['morning', 'day', 'evening', 'night']) {
    const entry = h.events.filter(event => event.type === 'botTextEntry' && event.data.key === key).at(-1).data;
    assert.equal(entry.variants.length, 5); assert(entry.variants.every(text => text.includes('{Nick}')));
  }
  const old = h.events.filter(event => event.type === 'botTextEntry' && event.data.key === 'interest').at(-1).data.revision;
  const values = Array(12).fill('\\'.repeat(300));
  const payload = { key: 'interest', variants: values, expected: old, requestId: 'om-varianten-1' };
  assert(JSON.stringify(payload).length < 10000, 'Ein Revisionswert vermeidet die doppelte Übertragung voller Textreihen');
  act('saveBotText', payload);
  assert.equal(h.appPersistence.getObject('onlyMenBotTextsV1').templates.interest.length, 12);
  assert.equal(h.events.at(-1).data.requestId, 'om-varianten-1'); assert.equal(h.events.at(-1).type, 'administrationRequestCompleted');
  act('saveBotText', { key: 'interest', variants: ['Veralteter Entwurf'], expected: old });
  assert.equal(h.appPersistence.getObject('onlyMenBotTextsV1').templates.interest.length, 12, 'Ein veralteter Entwurf überschreibt keine neueren Serverdaten');
  act('saveBotAnnouncement', { messages: values }); assert.equal(h.appPersistence.getObject('onlyMenBotAnnouncementsV1').messages.length, 12);
  assert.equal(h.rejectedEvents.length, 0);
}
{
  const { h, act } = setup();
  act('savePartnerAdvertising', { index: 0, channel: 'Alt', messages: ['Besuche {Channel}'] });
  act('savePartnerAdvertising', { index: 0, channel: 'Neu', messages: ['°>Hier|/go Alt<°'] });
  assert.deepEqual(h.appPersistence.getObject('onlyMenPartnerAdvertisingV1').partners[0].messages, ['{Channel:Hier}']);
  act('sendPartnerAdvertising', { confirmed: true }); assert.match(h.publicMessages.at(-1).message, /°>Hier\|\/go Neu<°/);
  act('savePartnerAdvertisingSettings', { enabled: true, intervalMinutes: 15 });
  h.advance(14 * 60000); act('sendPartnerAdvertising', { confirmed: true });
  const count = h.publicMessages.length; h.advance(60000); assert.equal(h.publicMessages.length, count, 'Sofortversand beginnt einen neuen regulären Abstand');
  h.advance(14 * 60000); assert.equal(h.publicMessages.length, count + 1);
}
{
  const { h, act } = setup(), subscriber = h.user(2); h.seedProfile(subscriber);
  h.receive(subscriber, 'saveNewsletterPreferences', { enabled: true, topics: ['app'] });
  act('saveNewsletterDraft', { topic: 'app', subject: 'Dauerhafte Vorlage', text: 'Gespeicherter Standardtext' });
  act('sendNewsletter', { topic: 'app', subject: 'Einmalige Nachricht', text: 'Nur diese sichtbare Zusatzmeldung versenden.', confirmed: true });
  assert.match(subscriber.messages[0], /Einmalige Nachricht/);
  assert.equal(h.appPersistence.getObject('onlyMenNewsletterV1').drafts.app.subject, 'Dauerhafte Vorlage', 'Eine Zusatzmeldung speichert oder verändert die Vorlage nicht');
  h.receive(subscriber, 'saveNewsletterPreferences', { enabled: false, topics: ['app'] });
  assert.equal(subscriber.getPersistence().getObject('onlyMenNewsletterSubscriptionV1', null), null);
}
console.log('Kommunikation: flexible Varianten, Revisionskonflikte, Zeitpläne, Begrüßungen, freiwillige Abos, einmalige Newsletter und Updateschutz geprüft.');
