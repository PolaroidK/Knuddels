'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const source = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'client', 'app', 'navigation.js'), 'utf8');

function loadNavigation(client) {
  const root = {};
  const navigation = [{ getAttribute: () => 'moments', classList: { toggle: () => {} }, setAttribute: () => {}, removeAttribute: () => {} }];
  let keydown;
  const document = {
    addEventListener: (type, handler) => { if (type === 'keydown') keydown = handler; },
    getElementById: () => root,
    querySelector: () => root,
    querySelectorAll: selector => selector === '[data-view]' ? navigation : []
  };
  vm.runInNewContext(source, { document, window: { MichaseckeClient: client } });
  return () => keydown;
}

const calls = [];
const overlayClient = {
  currentView: 'moments',
  isOverlay: true,
  isPopup: false,
  store: { shell: {} },
  byId: () => ({}),
  closeOverlay: () => calls.push('closeOverlay'),
  closePopup: () => calls.push('closePopup'),
  loadView: view => calls.push(`loadView:${view}`),
  openAdminPopup: () => calls.push('openAdminPopup'),
  openOverlay: view => calls.push(`openOverlay:${view}`)
};

const getKeydownHandler = loadNavigation(overlayClient);
overlayClient.showView('moments', false);
assert.deepStrictEqual(calls, [], 'Das erste Rendern eines Overlay-Views darf die Session nicht schließen.');

overlayClient.showView('moments', true);
assert.deepStrictEqual(calls, ['closeOverlay'], 'Ein erneuter Klick auf den aktiven Overlay-View darf ihn schließen.');

calls.length = 0;
overlayClient.bindNavigation();
getKeydownHandler()({ key: 'Escape' });
assert.deepStrictEqual(calls, ['closeOverlay'], 'Escape muss ein geöffnetes Overlay schließen.');

const popupCalls = [];
const popupClient = {
  currentView: 'living',
  isOverlay: false,
  isPopup: true,
  store: { shell: { isAdmin: true } },
  openOverlay: view => popupCalls.push(`openOverlay:${view}`)
};

loadNavigation(popupClient);
popupClient.showView('admin', false);
assert.strictEqual(popupClient.currentView, 'admin', 'Das Admin-Popup muss seine Ansicht selbst rendern.');
assert.deepStrictEqual(popupCalls, [], 'Das Admin-Popup darf kein zweites Overlay öffnen.');

const nonAdminCalls = [];
const nonAdminClient = {
  currentView: 'living',
  isOverlay: false,
  isPopup: false,
  store: { shell: { isAdmin: false } },
  byId: () => ({}),
  openAdminPopup: () => nonAdminCalls.push('openAdminPopup')
};

loadNavigation(nonAdminClient);
assert.strictEqual(nonAdminClient.showView('admin', true), false, 'Nicht berechtigte Personen dürfen keine Verwaltung öffnen.');
assert.deepStrictEqual(nonAdminCalls, [], 'Die Verwaltung darf ohne Freigabe nicht angefragt werden.');
