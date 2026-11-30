'use strict';
const assert = require('assert');
const load = require('../support/load-app-module');
let stored;
const App = { persistenceKeys: { polaroidMoments: 'moments' }, _getAppObject: () => stored, _setAppObject: (key, value) => { stored = value; return true; } };
load('server/repositories/polaroid-moment-repository.js', App);
assert.deepStrictEqual(Array.from(App._loadPolaroidMoments()), []);
assert.strictEqual(App._savePolaroidMoments(Array.from({ length: 70 }, (_, i) => ({ id: i }))), true);
assert.strictEqual(stored.length, 60);
