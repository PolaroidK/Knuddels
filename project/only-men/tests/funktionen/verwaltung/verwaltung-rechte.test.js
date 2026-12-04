// Stufe 3: Verwaltung nur für AppManager und Channelinhaber, an die eigene Sitzung gebunden; Wortfilter ohne Umgehung.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHarness } = require('../../hilfen/plattform');

test('Nutzer und reine Channel-Moderatoren erhalten keine Verwaltung und lösen keine Verwaltungsaktion aus', () => {
  for (const options of [{}, { moderator: true }]) {
    const h = createHarness(), user = h.user(1, options);
    h.seedProfile(user); h.start();
    h.app.chatCommands.om(user);
    assert.ok(!h.views.some(view => view.mode === 'popup'));
    assert.match(user.messages.at(-1), /nur für AppManager und Channelinhaber/);
    h.receive(user, 'sendBotAnnouncement', { message: 'Darf nicht erscheinen', confirmed: true });
    h.receive(user, 'savePartnerAdvertising', { index: 0, channel: 'Unbefugt', messages: ['Text', '', '', ''] });
    h.receive(user, 'addBlockedWord', { word: 'testwort' });
    assert.equal(h.publicMessages.length, 0);
    assert.equal(h.appPersistence.getObject('onlyMenPartnerAdvertisingV1', null), null);
    assert.deepEqual(h.appPersistence.getObject(h.OM.config.blockedWordsKey, []), []);
  }
});

test('alte Sitzungen handeln nicht, und Rechte werden bei jeder Aktion erneut geprüft', () => {
  const h = createHarness(), user = h.user(1, { manager: true });
  h.start(); h.app.chatCommands.om(user);
  const oldView = h.lastView(user), staleSession = h.session(user);
  h.app.chatCommands.om(user);
  h.app.onEventReceived(user, 'sendBotAnnouncement', { message: 'Veraltet', confirmed: true }, { getAppContent: () => oldView, sendEvent: staleSession.sendEvent });
  assert.equal(h.publicMessages.length, 0);
  oldView.closeListeners.forEach(listener => listener(user, oldView));
  h.receive(user, 'sendBotAnnouncement', { message: 'Neue Sitzung', confirmed: true });
  assert.equal(h.publicMessages.length, 1, 'Ein alter Close-Listener vergisst das neue Fenster nicht.');
  user.isAppManager = () => false;
  h.receive(user, 'sendBotAnnouncement', { message: 'Rechte verloren', confirmed: true });
  assert.equal(h.publicMessages.length, 1);
});

test('gesperrte Wörter lassen sich nicht mit Leerzeichen oder Leetspeak umgehen und überstehen das Neuladen', () => {
  const h = createHarness(), manager = h.user(1, { manager: true }), author = h.user(2);
  h.seedProfile(author); h.start(); h.app.chatCommands.om(manager);
  const words = ['verboten', 'constructor', '__proto__'];
  for (const word of words) h.receive(manager, 'addBlockedWord', { word });
  const filter = h.OM.service.createWordFilterService(h.OM.repository.createChannelStateRepository());
  assert.deepEqual(Array.from(filter.current()).sort(), words.slice().sort());
  const message = text => ({ getText: () => text, getAuthor: () => author });
  assert.equal(h.app.mayShowPublicMessage(message('Das ist v e r b 0 t e n.')), false);
  assert.match(author.messages.at(-1), /„verboten“/);
  assert.equal(h.app.mayShowPublicMessage(message('harmlos bleibt erlaubt')), true);
});

test('ein veralteter Textentwurf überschreibt keine neueren Serverdaten', () => {
  const h = createHarness(), manager = h.user(1, { manager: true });
  h.start(); h.app.chatCommands.om(manager);
  h.receive(manager, 'refreshBotTexts');
  const revision = h.events.filter(event => event.type === 'botTextEntry' && event.data.key === 'interest').at(-1).data.revision;
  h.receive(manager, 'saveBotText', { key: 'interest', variants: ['Neuer Text {Nick}'], expected: revision });
  h.receive(manager, 'saveBotText', { key: 'interest', variants: ['Veralteter Entwurf'], expected: revision });
  assert.deepEqual(h.appPersistence.getObject('onlyMenBotTextsV1').templates.interest, ['Neuer Text {Nick}']);
});
