// Stufe 3: Fensterregeln des Servers – Headerbar in den Plattformgrenzen, genau ein eigenes Inhalts-Overlay,
// Verwaltung als eigenes Popup.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadAppModule } = require('../../hilfen/app-modul');

function HTMLFile(assetPath, pageData) { this.assetPath = assetPath; this.pageData = pageData; }

test('Headerbar öffnet mit zentraler Höhe innerhalb 240 bis 500 Pixel und verweigert Werte außerhalb', () => {
  let height;
  const App = loadAppModule('transport/headerbar-configuration.js', { panelPayloadLimit: 9500, _payloadSize: value => JSON.stringify(value).length, _isOwnHeaderbarSession: () => false });
  loadAppModule('transport/user-panel-presenter.js', App, { HTMLFile, AppContent: { headerbarContent: (file, value) => { height = value; return { setResponsive: () => {} }; } } });
  const { height: configured, minimumHeight, maximumHeight } = App.headerbarConfiguration;
  assert.deepEqual([minimumHeight, maximumHeight], [240, 500]);
  assert.ok(Number.isInteger(configured) && configured >= minimumHeight && configured <= maximumHeight);
  const user = { canSendAppContent: () => true, sendAppContent: () => {}, sendPrivateMessage: () => assert.fail('Keine Fehlermeldung erwartet.') };
  assert.equal(App._showUserPanel(user, { pageData: { initialView: 'living' } }), true);
  assert.equal(height, configured);
  App.headerbarConfiguration = Object.assign({}, App.headerbarConfiguration, { height: 501 });
  assert.equal(App._showUserPanel(user, { pageData: {} }), false);
});

test('Inhalts-Overlays: ein eigenes Overlay wechselt die Ansicht, ein fremdes bleibt unangetastet, Verwaltung öffnet als Popup', () => {
  const notices = [], logs = [];
  let shown, switched, removed = 0;
  const App = loadAppModule('transport/overlay-presenter.js', { overlayConfiguration: { assetPath: 'overlay.html', width: 550, height: 400 },
    _logApplicationWarning: message => logs.push(message), _sendPrivateText: (user, message) => { notices.push(message); return true; } },
  { HTMLFile, AppViewMode: { Overlay: 'Overlay' }, AppContent: { overlayContent: (file, width, height) => ({ file, width, height, setResponsive: () => {} }) } });
  const session = (asset, extra) => Object.assign({ getAppViewMode: () => 'Overlay', getAppContent: () => ({ getHTMLFile: () => ({ getAssetPath: () => asset }) }) }, extra);
  const user = (id, current, extra) => Object.assign({ getUserId: () => id, getAppContentSession: () => current, canShowAppViewMode: () => true, canSendAppContent: () => true }, extra);
  const prepared = view => ({ view, pageData: { presentation: 'overlay' } });

  assert.equal(App._showPanelOverlay(user('neu', null, { sendAppContent: content => { shown = content; return {}; } }), prepared('today')), true);
  assert.deepEqual([shown.width, shown.height, shown.file.assetPath], [550, 400, 'overlay.html']);
  const own = session('overlay.html', { sendEvent: (type, data) => { switched = { type, data }; } });
  assert.equal(App._showPanelOverlay(user('eigen', own, { sendAppContent: () => assert.fail('Ein Wechsel öffnet kein zweites Overlay.') }), prepared('moments')), true);
  assert.deepEqual([switched.type, switched.data.view], ['overlayView', 'moments']);
  const foreign = session('other.html', { remove: () => { removed++; } });
  assert.equal(App._showPanelOverlay(user('fremd', foreign, { sendAppContent: () => assert.fail('Ein fremdes Fenster darf nicht ersetzt werden.') }), prepared('today')), false);
  assert.equal(removed, 0); assert.match(notices.pop(), /anderes Fenster/);
  assert.equal(App._showPanelOverlay(user('ohne', null, { canShowAppViewMode: () => false, sendAppContent: () => null }), prepared('today')), false);
  assert.match(notices.pop(), /unterstützt dieses Fenster/); assert.ok(logs.some(message => message.includes('abgelehnt')));

  let popup;
  const admin = loadAppModule('transport/admin-popup-presenter.js', { adminPopupConfiguration: { assetPath: 'index.html', width: 840, height: 620 } },
    { HTMLFile, AppViewMode: { Popup: 'Popup', Headerbar: 'Headerbar' }, AppContent: { popupContent: (file, width, height) => ({ file, width, height, setResponsive: () => {} }) } });
  const manager = { canShowAppViewMode: () => true, canSendAppContent: () => true, sendAppContent: content => { popup = content; return { getAppContent: () => content }; } };
  assert.equal(admin._showAdminPopup(manager, { popup: { pageData: { initialView: 'admin' } } }), true);
  assert.equal(popup.width, 840);
});
