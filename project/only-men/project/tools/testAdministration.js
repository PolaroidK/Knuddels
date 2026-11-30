// Prüft Verwaltungsrechte, geschützte Sessions und den tatsächlichen Versandrhythmus.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { createHarness } = require('./platformAudit/KnuddelsBoundaryHarness');

function administration(options = { manager: true }) {
  const h = createHarness(), user = h.user(1, options);
  h.user(99); h.start(); h.app.chatCommands.om(user);
  return { h, user, receive: (type, data) => h.receive(user, type, data) };
}
for (const options of [{}, { moderator: true }, { owner: false, manager: false }]) {
  const h = createHarness(), user = h.user(1, options);
  h.app.chatCommands.om(user);
  assert.equal(h.views.length, 0, 'Nutzer und reine Channel-Moderatoren erhalten kein Verwaltungsfenster');
  assert.match(user.messages.at(-1), /nur für AppManager und Channelinhaber/);
  h.receive(user, 'sendBotAnnouncement', { message: 'Darf nicht erscheinen', confirmed: true });
  h.receive(user, 'savePartnerAdvertising', { index: 0, channel: 'Unbefugt', messages: ['Text', '', '', ''] });
  assert.equal(h.publicMessages.length, 0);
  assert.equal(h.appPersistence.getObject('onlyMenPartnerAdvertisingV1', null), null);
}
for (const options of [{ manager: true }, { owner: true }, { manager: true, gender: 'female' }]) {
  const { h, user, receive } = administration(options);
  assert.equal(h.lastView(user).width, 850);
  assert.equal(h.lastView(user).height, 720);
  assert.deepEqual(Object.keys(h.lastView(user).html.pageData).sort(), ['role', 'version']);
  receive('refreshAdministrationStatus');
  assert(h.events.some(event => event.type === 'administrationStatus'), 'Verwaltung benötigt keine Kontaktanzeigen-Einwilligung');
  receive('addBlockedWord', { word: 'gesperrt' });
  assert.deepEqual(h.appPersistence.getObject(h.OM.config.blockedWordsKey, []), ['gesperrt']);
  h.targetRelease.version = h.nextVersion; h.targetRelease.buildNumber = h.OM.buildNumber + 1;
  h.changedAppFiles.push('main.js'); receive('requestAdministrationUpdate'); assert.equal(h.updates.length, 1);
  receive('requestAdministrationUpdate'); assert.equal(h.updates.length, 1);
}
{
  const { h, user, receive } = administration();
  const oldView = h.lastView(user), staleSession = h.session(user);
  h.app.chatCommands.om(user);
  // Eine echte alte Session bleibt an ihren alten Inhalt gebunden.
  const originalSession = { getAppContent: () => oldView, sendEvent: staleSession.sendEvent };
  h.app.onEventReceived(user, 'sendBotAnnouncement', { message: 'Veraltet', confirmed: true }, originalSession);
  assert.equal(h.publicMessages.length, 0);
  oldView.closeListeners.forEach(listener => listener(user, oldView));
  receive('sendBotAnnouncement', { message: 'Neue Session', confirmed: true });
  assert.equal(h.publicMessages.length, 1, 'Ein alter Close-Listener darf das neue Fenster nicht vergessen');
  user.isAppManager = () => false;
  receive('sendBotAnnouncement', { message: 'Rechte verloren', confirmed: true });
  assert.equal(h.publicMessages.length, 1, 'Rechte werden bei jeder Aktion erneut geprüft');
  assert(h.events.some(event => event.type === 'administrationDenied'));
}
{
  const { h, user, receive } = administration({ owner: true });
  const records = Array.from({ length: 12 }, (_, index) => ({ id: 'r' + index, createdAt: h.context.Date.now() - index,
    subject: 'Person ' + index, reason: '"\\'.repeat(250), status: index === 11 ? 'Erledigt' : 'Neu', reporter: 'Geheim' }));
  h.appPersistence.setObject(h.OM.config.reportsKey, records);
  receive('refreshAdministrationReports', { status: 'Neu', page: 1 });
  const meta = h.events.filter(event => event.type === 'administrationReportsMeta').at(-1).data;
  assert.equal(meta.open, 11); assert.equal(meta.pages, 3);
  const packets = h.events.filter(event => event.type === 'administrationReportsUpdated');
  assert.equal(packets.flatMap(event => event.data.reports).length, 5);
  assert(!JSON.stringify(packets).includes('Geheim'));
  assert.equal(h.rejectedEvents.length, 0);
  receive('completeAdministrationReport', { id: 'r0' });
  assert.equal(h.reports().find(report => report.id === 'r0').status, 'Erledigt');
  receive('refreshAdministrationReports', { status: 'Alle', query: 'Person 11', page: 99 });
  assert.equal(h.events.filter(event => event.type === 'administrationReportsMeta').at(-1).data.matching, 1);
  h.app.onUserLeft(user); receive('refreshAdministrationReports', { status: 'Alle' });
  assert.equal(h.events.at(-1).type, 'administrationDenied');
}
{
  const { h, receive } = administration();
  receive('savePartnerAdvertising', { index: 0, channel: 'Partner A', messages: ['Besuche {Channel}', 'Hallo von {Channel}', '', ''] });
  receive('savePartnerAdvertising', { index: 1, channel: 'Partner B', messages: ['Willkommen bei {Channel}', '', '', ''] });
  receive('savePartnerAdvertisingSettings', { enabled: true, intervalMinutes: 15 });
  h.advance(15 * 60000 - 1); assert.equal(h.publicMessages.length, 0);
  h.advance(1); assert.equal(h.publicMessages.length, 1);
  assert.match(h.publicMessages[0].message, /°>Partner [AB]\|\/go Partner [AB]<°/);
  assert(!h.publicMessages[0].message.includes('{Channel}'));
  h.advance(15 * 60000); assert.equal(h.publicMessages.length, 2);
  receive('savePartnerAdvertisingSettings', { enabled: true, intervalMinutes: 60 });
  h.advance(59 * 60000); assert.equal(h.publicMessages.length, 2);
  h.advance(60000); assert.equal(h.publicMessages.length, 3, '60 Minuten bedeuten einen festen stündlichen Abstand');
  receive('savePartnerAdvertisingSettings', { enabled: true, intervalMinutes: 14 });
  assert.equal(h.appPersistence.getObject('onlyMenPartnerAdvertisingV1').intervalMinutes, 60);
  receive('savePartnerAdvertising', { index: 2, channel: 'Dritter', messages: ['a', 'b', 'c', 'd', 'e'] });
  assert.equal(h.appPersistence.getObject('onlyMenPartnerAdvertisingV1').partners[2].channel, '');
  receive('savePartnerAdvertisingSettings', { enabled: false, intervalMinutes: 60 });
  h.advance(180 * 60000); assert.equal(h.publicMessages.length, 3);
  receive('savePartnerAdvertising', { index: 0, channel: 'Neu benannt', messages: ['Besuche {Channel}', '', '', ''] });
  receive('savePartnerAdvertising', { index: 1, channel: '', messages: ['', '', '', ''] });
  receive('sendPartnerAdvertising', { confirmed: true }); assert.match(h.publicMessages.at(-1).message, /Neu benannt/);
  receive('savePartnerAdvertisingSettings', { enabled: true, intervalMinutes: 15 });
  const before = h.publicMessages.length;
  h.app.onPrepareShutdown(); h.app.onShutdown(); h.advance(180 * 60000); assert.equal(h.publicMessages.length, before);
  assert.equal(h.timers.size, 0, 'Beim Herunterfahren bleibt kein Versandtimer aktiv');
}
{
  const { h, receive } = administration({ owner: true });
  receive('refreshBotAnnouncements');
  assert.equal(h.events.filter(event => event.type === 'botAnnouncementTemplates').flatMap(event => event.data.templates).filter(Boolean).length, 4);
  receive('sendBotAnnouncement', { message: 'Eine öffentliche Erklärung', confirmed: true });
  assert.equal(h.publicMessages.at(-1).message, 'Eine öffentliche Erklärung');
  receive('saveBotAnnouncementSettings', { enabled: true, intervalMinutes: 15 });
  h.advance(15 * 60000); assert.equal(h.publicMessages.length, 2);
  receive('saveBotAnnouncement', { messages: ['Ein neuer Erklärungstext', 'Achte auf respektvollen Umgang.'] });
  assert.equal(h.appPersistence.getObject('onlyMenBotAnnouncementsV1').messages[1], 'Achte auf respektvollen Umgang.');
  receive('saveBotAnnouncementSettings', { enabled: false, intervalMinutes: 15 });
  h.advance(30 * 60000); assert.equal(h.publicMessages.length, 2);
  assert.equal(h.rejectedEvents.length, 0);
}
{
  const { h, receive } = administration();
  vm.runInContext('Math.random = function() { return 0.99; };', h.context);
  receive('savePartnerAdvertising', { index: 0, channel: 'Erster', messages: ['A1', 'A2', 'A3', 'A4'] });
  receive('savePartnerAdvertising', { index: 2, channel: 'Dritter', messages: ['C1', 'C2', 'C3', 'C4'] });
  receive('sendPartnerAdvertising', { confirmed: true }); assert.match(h.publicMessages.at(-1).message, /Dritter.*C4/);
  receive('savePartnerAdvertising', { index: 0, channel: '"\\'.repeat(25), messages: Array(4).fill('"\\'.repeat(150)) });
  receive('refreshPartnerAdvertising'); assert.equal(h.rejectedEvents.length, 0, 'Jeder Partner wird in einem eigenen begrenzten Ereignis übertragen');
}
{
  const { h, receive } = administration();
  receive('savePartnerAdvertising', { index: 0, channel: 'Partner', messages: ['Eine Nachricht', '', '', ''] });
  receive('savePartnerAdvertisingSettings', { enabled: true, intervalMinutes: 15 });
  h.advance(5 * 60000); h.app.onShutdown(); h.advance(2 * 60000); h.start();
  h.advance(8 * 60000 - 1); assert.equal(h.publicMessages.length, 0);
  h.advance(1); assert.equal(h.publicMessages.length, 1, 'Ein zukünftiger Versandtermin übersteht den Neustart');
  h.app.onShutdown(); h.advance(30 * 60000); h.start();
  assert.equal(h.publicMessages.length, 1, 'Nach längerer Auszeit wird keine überfällige Werbung sofort nachgesendet');
  h.advance(15 * 60000); assert.equal(h.publicMessages.length, 2);
}
{
  const h = createHarness(), user = h.user(1, { owner: true });
  const originalAccess = h.context.KnuddelsServer.getAppAccess;
  h.context.KnuddelsServer.getAppAccess = () => ({ getOwnInstance: () => Object.assign(originalAccess().getOwnInstance(), { isRootInstance: () => false }) });
  h.app.chatCommands.om(user);
  h.receive(user, 'saveBotAnnouncementSettings', { enabled: true, intervalMinutes: 15 });
  h.start(); h.advance(60 * 60000);
  assert.equal(h.publicMessages.length, 0, 'Tochterinstanzen legen keine zusätzlichen Versandtimer an');
}
console.log('Verwaltung: Rechte, Sessionbindung, Meldungen, feste Intervalle, Neustarts und öffentliche Botnachrichten erfolgreich geprüft.');
