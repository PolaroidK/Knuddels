const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { installViews } = require('../../support/backend-views');

const source = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'games', 'knuddelkreuz', 'ui', 'HogKnuddelkreuzOverlay.js'), 'utf8');

test('öffnet Knuddelkreuz mit Desktop-Startgröße und dynamischer mobiler Anpassung', () => {
  const context = { HOG: { ui: {}, version: '1.0', core: { getChannelColours: () => ({}), htmlFile: (name, data) => ({ name, data }) } }, AppContent: { popupContent: (file, width, height) => ({ file, width, height, setResponsive(value) { this.responsive = value; } }) }, AppViewMode: { Popup: 'popup' } };
  const user = { getUserId: () => 1, getNick: () => 'Alex', canShowAppViewMode: () => true, getAppContentSession: () => null, sendAppContent: content => { user.content = content; return {}; } };
  const views = installViews(context); views.attach(user);
  vm.runInNewContext(source, context);
  context.HOG.ui.createKnuddelkreuzOverlay({ get: () => ({ sound: true }) }).openGameForUser(user, { matchId: 'test-match' });
  assert.deepEqual([user.content.width, user.content.height], [820, 640]);
  assert.equal(user.content.responsive, true);
});
