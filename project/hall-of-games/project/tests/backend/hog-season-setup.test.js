const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const file = path.resolve(__dirname, '..', '..', 'src', 'backend', 'ui', 'HogSeasonSetup.js');
function setup() {
  const messages = [], opened = [], started = [], active = { value: null };
  const user = { getUserId: () => 1, getNick: () => 'Alex', isChannelModerator: () => true, canShowAppViewMode: () => true, sendAppContent: (content) => { assert.equal(content.getLoadConfiguration().enabled, false); const session = { remove: () => { session.removed = true; } }; opened.push({ content, session }); return session; } };
  const context = { HOG: { version: '1.0', core: { getChannelColours: () => ({}), htmlFile: (pathname, data) => new context.HTMLFile(pathname, data) }, ui: {} }, KnuddelsServer: { getDefaultBotUser: () => ({ sendPrivateMessage: (text) => messages.push(text) }) }, AppViewMode: { Popup: 'popup' }, AppContent: { popupContent: (file, width, height) => { const loading = { enabled: true, setEnabled(value) { this.enabled = value; } }; return { file, width, height, getLoadConfiguration: () => loading, setResponsive(value) { this.responsive = value; } }; } }, HTMLFile: function (pathname, data) { this.pathname = pathname; this.data = data; } };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../src/backend/core/HogViewSessions.js'), 'utf8'), context, { filename: 'HogViewSessions.js' });
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), context, { filename: 'HogSeasonSetup.js' });
  const season = { active: () => active.value, start: (actor, config) => { started.push({ actor, config }); active.value = { number: 1, name: config.name }; return active.value; } };
  return { user, messages, opened, started, setup: context.HOG.ui.createSeasonSetup(season, { list: () => [{ id: 'billiard', title: 'Billard' }, { id: 'mory', title: 'Knuddelpärchen' }] }) };
}

test('öffnet die Saison-Einrichtung ausschließlich für MCMs mit Spieleliste', () => {
  const { user, opened, messages, setup: dialog } = setup(), guest = Object.assign({}, user, { isChannelModerator: () => false });
  assert.equal(dialog.open(guest), null); assert.match(messages[0], /nur für Channelmoderatoren/);
  dialog.open(user); assert.equal(opened[0].content.file.pathname, 'season-setup.html'); assert.deepEqual([opened[0].content.width, opened[0].content.height], [480, 520]); assert.equal(opened[0].content.file.data.games.length, 2);
});

test('startet nur mit mindestens einem bekannten ausgewählten Spiel', () => {
  const { user, messages, opened, started, setup: dialog } = setup();
  dialog.open(user); dialog.onEventReceived(user, 'hog:season:start', { name: 'Herbstliga', games: ['unbekannt'] }, opened[0].session);
  assert.equal(started.length, 0); assert.match(messages.at(-1), /mindestens ein Spiel/);
  dialog.onEventReceived(user, 'hog:season:start', { name: 'Herbstliga', description: 'Test', games: ['billiard', 'unbekannt', 'billiard'] }, opened[0].session);
  assert.deepEqual(started[0].config, { name: 'Herbstliga', description: 'Test', games: ['billiard'] }); assert.equal(opened[0].session.removed, true);
});
