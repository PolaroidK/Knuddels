'use strict';
const assert = require('assert');
const load = require('../support/load-app-module');
let stored;
const App = { persistenceKeys: { roomState: 'room' }, _getAppObject: (key, fallback) => stored === undefined ? fallback : stored, _setAppObject: (key, value) => { stored = value; return true; } };
load('server/repositories/room-state-repository.js', App);
assert.strictEqual(App._loadRoomState().catMood, 'sleepy');
assert.strictEqual(App._saveRoomState({ catMood: 'curious' }), true);
assert.strictEqual(App._loadRoomState().catMood, 'curious');
