// Stufe 1: Berechtigungen und Eingangsgrenzen. Verwaltung, fremde Gästebucheinträge, fremde Channels sowie
// unbekannte oder zu große Clientereignisse werden abgewiesen; zu große Ereignisse verlassen den Server nicht.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadAppModule, loadSingle } = require('../hilfen/app-modul');

test('ohne Berechtigung bleiben Verwaltung, fremde Gästebucheinträge und fremde Channels gesperrt', () => {
  const guest = { _isMichaseckeAdmin: () => false, _cleanText: value => String(value || '') };
  const cases = [
    ['Verwaltungsansicht', () => loadSingle('application/services/load-admin.js', { ...guest })({}).errorScope, 'admin'],
    ['Einstellungen speichern', () => loadSingle('application/use-cases/save-settings.js', { ...guest })({}, {}).errorScope, 'admin'],
    ['Verwaltungs-Popup', () => loadSingle('application/use-cases/open-admin-popup.js', { _prepareAdminPopup: () => null })('Gast'), null],
    ['fremden Gästebucheintrag löschen', () => /Verfasser/.test(loadSingle('application/use-cases/delete-guestbook-entry.js',
      { ...guest, _getGuestbook: () => [{ id: '1' }], _userId: () => '2', _isGuestbookDeleteAllowed: () => false })({}, { id: '1' }).message), true],
    ['Start in fremdem Channel', () => {
      const app = { _loadMichaseckeSettings: () => ({}), _isRunningInAllowedChannel: () => false, _getRunningChannelName: () => '/falsch' };
      return loadSingle('application/use-cases/start-application.js', app)().blocked && app._channelStartupBlocked;
    }, true],
  ];
  for (const [label, run, expected] of cases) assert.equal(run(), expected, label);
});

test('unbekannte und zu große Clientereignisse werden abgewiesen; zu große Antworten werden nicht gesendet', () => {
  const errors = [], sent = [], logged = [];
  const App = loadAppModule('transport/payload-guard.js', {}, { KnuddelsServer: { getDefaultLogger: () => ({ error: message => logged.push(message) }) } });
  const session = { sendEvent: (type, data) => sent.push(type) };
  assert.equal(App._sendSessionEvent(session, 'klein', { ok: true }), true);
  assert.equal(App._sendSessionEvent(session, 'gross', { text: 'x'.repeat(10001) }), false);
  assert.deepEqual(sent, ['klein']); assert.equal(logged.length, 1);
  assert.equal(App._isTextWithinLimit('x'.repeat(9501), App.chatMessageLimit), false);

  let handled = 0;
  Object.assign(App, { _cleanText: value => String(value || '').substring(0, 100), _presentApplicationResult: () => true,
    _loadPanelShell: () => { handled++; return { eventType: 'panelShell', payload: {} }; },
    _sendSessionEvent: (target, type) => { errors.push(type); } });
  loadAppModule('controllers/client-event-registry.js', App);
  for (const [type, data] of [['unbekannt', {}], ['loadPanelShell', { text: 'x'.repeat(9500) }]]) {
    assert.equal(App._dispatchClientEvent({ user: {}, session: {}, type, data }), false, type);
  }
  assert.deepEqual(errors, ['actionError', 'actionError']);
  assert.equal(handled, 0, 'Abgewiesene Ereignisse erreichen keinen Use Case.');
});
