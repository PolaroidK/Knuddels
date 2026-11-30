const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.resolve(__dirname, '../../src/backend/ui/HogGamesHeader.js'), 'utf8');
const viewsSource = fs.readFileSync(path.resolve(__dirname, '../../src/backend/core/HogViewSessions.js'), 'utf8');
const messagesSource = fs.readFileSync(path.resolve(__dirname, '../../src/backend/core/HogGameAccessAnnouncements.js'), 'utf8');

function setup(allowed = ['Headerbar'], result = 'success') {
  const sent = [], messages = [], checked = []; let active = null;
  const user = {
    getClientType: () => 'IOS',
    canShowAppViewMode: (mode) => allowed.includes(mode),
    canSendAppContent: (content) => { assert.equal(content.getLoadConfiguration().enabled, false); checked.push(content); return result !== 'denied'; },
    getAppContentSession: () => active,
    sendAppContent(content) {
      if (result === 'throw') throw new Error('Öffnen fehlgeschlagen');
      if (result === 'null') return null;
      const session = { getAppContent: () => content, sendEvent() {} };
      content.replaceWithAppContent = (next) => { content = next; };
      active = session; sent.push(session); return session;
    }
  };
  const context = { HOG: { version: '1.0', core: { getChannelColours: () => ({}), assetPath: (file) => file, htmlFile: (file, data) => ({ getAssetPath: () => file, data }) }, ui: {} }, AppViewMode: { Headerbar: 'Headerbar', Popup: 'Popup' }, AppContent: { headerbarContent: (file, height) => { const loading = { enabled: true, setEnabled(value) { this.enabled = value; } }; return { getHTMLFile: () => file, height, getLoadConfiguration: () => loading, setResponsive() {} }; } } };
  vm.runInNewContext(viewsSource, context, { filename: 'HogViewSessions.js' });
  vm.runInNewContext(source, context, { filename: 'HogGamesHeader.js' });
  vm.runInNewContext(messagesSource, context, { filename: 'HogGameAccessAnnouncements.js' });
  const values = {}, announcements = context.HOG.core.createGameAccessAnnouncements({ getString: (key, fallback) => values[key] || fallback, setString: (key, value) => { values[key] = value; } });
  const header = context.HOG.ui.createGamesHeader({ list: () => [] }, { list: () => [] }, (who) => { assert.equal(who, user); messages.push(announcements.entryUnavailableMessage()); });
  return { header, user, sent, messages, checked, announcements, allow(modes) { allowed = modes; }, fail(next) { result = next; }, foreign() { active = { getAppContent: () => ({ getHTMLFile: () => ({ getAssetPath: () => 'fremde-hilfe.html' }) }) }; return active; } };
}

for (const modes of [[], ['Popup']]) {
  test('automatischer Einstieg bleibt still, /games meldet verweigerte Headerbar: ' + modes.join(','), () => {
    const value = setup(modes);
    assert.equal(value.header.showTab(value.user), null);
    assert.equal(value.messages.length, 0);
    assert.equal(value.header.showHub(value.user), null);
    assert.equal(value.messages.length, 1); assert.equal(value.sent.length, 0);
  });
}

for (const failure of ['denied', 'null', 'throw']) {
  test('erfolgloser Öffnungsversuch wird nicht als Sitzung gemeldet: ' + failure, () => {
    const value = setup(['Headerbar'], failure);
    assert.equal(value.header.showTab(value.user), null); assert.equal(value.messages.length, 0);
    assert.equal(value.header.showHub(value.user), null); assert.equal(value.messages.length, 1);
    assert.equal(value.sent.length, 0); assert.equal(value.checked.length, 2);
  });
}

test('erlaubter IOS-Einstieg behält Headerbar und verwendet sie ohne zweite Ansicht weiter', () => {
  const value = setup(), first = value.header.showTab(value.user);
  assert.ok(first); assert.equal(first.getAppContent().height, 160);
  assert.equal(value.header.showHub(value.user, 'favourites'), first);
  assert.equal(first.getAppContent().getHTMLFile().data.catalogView, 'favourites');
  assert.equal(value.sent.length, 1); assert.equal(value.checked.length, 2); assert.equal(value.messages.length, 0);
});

test('fremde Headerbar wird beim ausdrücklichen Aufruf erhalten', () => {
  const value = setup(), foreign = value.foreign();
  assert.equal(value.header.showHub(value.user), null);
  assert.equal(value.user.getAppContentSession(), foreign);
  assert.equal(value.sent.length, 0); assert.equal(value.messages.length, 1);
});

test('abgelehnter Ersatz erhält die bisherige eigene Ansicht und nutzt den gespeicherten privaten Text', () => {
  const value = setup(), first = value.header.showTab(value.user), templates = value.announcements.templates();
  templates[2].text = 'Die Übersicht ist gerade nicht erreichbar. Bitte versuche es später noch einmal.';
  assert.equal(value.announcements.saveTemplates(templates).error, undefined);
  value.fail('denied');
  assert.equal(value.header.showHub(value.user), null);
  assert.equal(value.user.getAppContentSession(), first); assert.equal(value.sent.length, 1);
  assert.deepEqual(value.messages, [templates[2].text]);
});
