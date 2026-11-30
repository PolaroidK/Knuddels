'use strict';

const assert = require('assert');
const load = require('../support/load-app-module');

const calls = [], errors = [];
const App = {
  panelPayloadLimit: 9500,
  _cleanText: value => String(value || '').substring(0, 100),
  _payloadSize: value => JSON.stringify(value).length,
  _loadPanelShell: (user, data) => {
    calls.push({ user, data });
    return { eventType: 'panelShell', payload: {} };
  },
  _presentApplicationResult: (user, session, result) => ({ user, session, result }),
  _sendSessionEvent: (session, type, payload) => { errors.push({ session, type, payload }); }
};
[
  '_loadPanelView', '_saveUserPreferences', '_performLivingRoomAction', '_loadPolaroidPage',
  '_setDailyMood', '_completeDailyTask', '_addGuestbookEntry', '_loadGuestbookPage', '_deleteGuestbookEntry',
  '_saveMichaseckeSettings', '_runAutoUpdateFromAdmin'
].forEach(name => { App[name] = () => ({ eventType: name, payload: {} }); });

load('server/controllers/client-event-registry.js', App);
const user = { id: 1 }, session = { id: 2 };
const response = App._dispatchClientEvent({ user, session, type: 'loadPanelShell', data: { requested: true } });
assert.strictEqual(calls.length, 1);
assert.deepStrictEqual(calls[0], { user, data: { requested: true } });
assert.strictEqual(response.result.eventType, 'panelShell');

const unknown = App._dispatchClientEvent({ user, session, type: 'unknown', data: {} });
assert.strictEqual(unknown, false);
assert.strictEqual(errors.slice(-1)[0].type, 'actionError');
const oversized = App._dispatchClientEvent({ user, session, type: 'loadPanelShell', data: { text: 'x'.repeat(9500) } });
assert.strictEqual(oversized, false);
assert.strictEqual(errors.slice(-1)[0].type, 'actionError');
