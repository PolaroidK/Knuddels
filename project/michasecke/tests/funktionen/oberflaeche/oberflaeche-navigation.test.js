// Stufe 3: Clientnavigation – erstes Rendern schließt kein Overlay, Escape schließt nur das aktive Overlay,
// die Verwaltung bleibt Popup und ist ohne Berechtigung unerreichbar.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const CLIENT = path.resolve(__dirname, '..', '..', '..', 'src', 'client');
const run = (file, context) => vm.runInNewContext(fs.readFileSync(path.join(CLIENT, file), 'utf8'), context);

function navigation(client) {
  let keydown;
  const item = { getAttribute: () => 'moments', classList: { toggle: () => {} }, setAttribute: () => {}, removeAttribute: () => {} };
  run('app/navigation.js', { window: { MichaseckeClient: client }, document: {
    addEventListener: (type, handler) => { if (type === 'keydown') keydown = handler; }, getElementById: () => ({}), querySelector: () => ({}),
    querySelectorAll: selector => selector === '[data-view]' ? [item] : [] } });
  return () => keydown;
}

test('Overlay: erstes Rendern schließt nicht, erneuter Klick und Escape schließen nur das Overlay', () => {
  const calls = [];
  const client = { currentView: 'moments', isOverlay: true, isPopup: false, store: { shell: {} }, byId: () => ({}),
    closeOverlay: () => calls.push('closeOverlay'), closePopup: () => calls.push('closePopup'), loadView: view => calls.push('loadView:' + view),
    openAdminPopup: () => calls.push('openAdminPopup'), openOverlay: view => calls.push('openOverlay:' + view) };
  const keydown = navigation(client);
  client.showView('moments', false);
  assert.deepEqual(calls, [], 'Das erste Rendern eines Overlay-Views darf die Session nicht schließen.');
  client.showView('moments', true);
  client.bindNavigation(); keydown()({ key: 'Escape' });
  assert.deepEqual(calls, ['closeOverlay', 'closeOverlay']);
});

test('Verwaltung: Popup rendert selbst, Inhalts-Overlays und Personen ohne Berechtigung öffnen sie nicht', () => {
  const popupCalls = [];
  const popup = { currentView: 'living', isOverlay: false, isPopup: true, store: { shell: { isAdmin: true } }, openOverlay: view => popupCalls.push(view) };
  navigation(popup);
  popup.showView('admin', false);
  assert.equal(popup.currentView, 'admin'); assert.deepEqual(popupCalls, []);

  const guestCalls = [];
  const guest = { currentView: 'living', isOverlay: false, isPopup: false, store: { shell: { isAdmin: false } }, byId: () => ({}), openAdminPopup: () => guestCalls.push('admin') };
  navigation(guest);
  assert.equal(guest.showView('admin', true), false); assert.deepEqual(guestCalls, []);

  const overlay = { currentView: 'moments', isOverlay: true, make: () => ({ setAttribute: () => {} }), loadView: () => {}, closeOverlay: () => {} };
  const view = id => { const stage = { focus() {}, setAttribute() {} }; return { id, stage, focus() {}, classList: { toggle() {} }, querySelector: () => stage }; };
  const views = [view('view-moments'), view('view-today')];
  run('app/overlay-navigation.js', { window: { MichaseckeClient: overlay }, document: { addEventListener: () => {},
    querySelector: selector => { const current = views.find(item => item.id === 'view-' + overlay.currentView); return selector === '.view.active .stage' ? current.stage : current; },
    querySelectorAll: selector => selector === '.view' ? views : [] } });
  assert.equal(overlay.showOverlayView('admin', true), false, 'Die Verwaltung bleibt außerhalb der Inhalts-Overlays.');

  const page = { documentElement: { className: '' }, querySelector: () => ({ style: {} }), getElementById: () => ({ style: {} }) };
  const window = { Client: { pageData: { initialView: 'living', presentation: 'popup' } } };
  run('state/panel-state.js', { window, Client: window.Client, document: page });
  assert.equal(window.MichaseckeClient.currentView, 'admin', 'Ein Verwaltungs-Popup fällt nie auf die Wohnzimmeransicht zurück.');
});
