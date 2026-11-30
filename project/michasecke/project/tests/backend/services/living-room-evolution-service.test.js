'use strict';
const assert = require('assert');
const load = require('../support/load-app-module');
let room = {}, moments = [], sequence = 0;
const App = {
  _loadRoomState: () => room, _saveRoomState: value => { room = value; return true; },
  _transitionRoomState: options => Object.assign({}, options.state, { changed: options.actionId }),
  _eligiblePolaroidMoments: () => [{ type: 'snackChaos', nicks: ['A', 'B', 'C'] }],
  _loadPolaroidMoments: () => moments, _savePolaroidMoments: value => { moments = value; return true; },
  _newId: () => `moment-${++sequence}`
};
load('server/services/living-room-evolution-service.js', App);
let result = App._evolveLivingRoom({ actionId: 'snack', day: '2026-07-22', now: 10 });
assert.strictEqual(result.room.changed, 'snack');
assert.strictEqual(result.unlocked.length, 1);
result = App._evolveLivingRoom({ actionId: 'snack', day: '2026-07-22', now: 11 });
assert.strictEqual(result.unlocked.length, 0, 'Ein Moment wurde am selben Tag doppelt gespeichert.');
