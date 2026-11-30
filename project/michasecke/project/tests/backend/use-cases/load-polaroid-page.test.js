'use strict';
const assert = require('assert');
const load = require('../support/load-use-case');
const App = { polaroidMomentCatalog: {}, _isHumanUser: () => true, _loadPolaroidMoments: () => [], _projectPolaroidAlbum: options => ({ page: options.page }) };
const run = load('load-polaroid-page', App);
assert.strictEqual(run({}, { page: 2 }).payload.page, 2);
App._isHumanUser = () => false;
assert.strictEqual(run({}, {}).errorScope, 'moment');
